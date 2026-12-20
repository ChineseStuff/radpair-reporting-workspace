import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createAutosave, type SaveResult, type ServerReport } from "./autosave.ts";

const ok = (version: number): SaveResult => ({
  ok: true,
  version,
  updatedAt: "2026-12-19T00:00:00Z",
});
const client: SaveResult = {
  ok: false,
  failure: { kind: "client", message: "Caption is too long" },
};
const network: SaveResult = { ok: false, failure: { kind: "network" } };
const report = (
  version: number,
  status: "draft" | "signed" = "draft",
  content: unknown = { text: "other" },
): ServerReport => ({
  version,
  status,
  content,
  updatedAt: "2026-12-19T00:00:00Z",
  signedAt: null,
  signedBy: null,
});

function setup() {
  const calls: { doc: unknown; base: number; resolve: (result: SaveResult) => void }[] = [];
  const save = vi.fn(
    (doc: unknown, base: number) =>
      new Promise<SaveResult>((resolve) => calls.push({ doc, base, resolve })),
  );

  return { autosave: createAutosave({ initialVersion: 1, save }), calls };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it("flush cancels a pending retry and does not duplicate a success", async () => {
  const { autosave, calls } = setup();
  autosave.change({ text: "A" });
  await vi.advanceTimersByTimeAsync(1000);
  calls[0]!.resolve(network);
  await vi.advanceTimersByTimeAsync(0);

  const flushed = autosave.flush();
  expect(calls.length).toBe(2);
  calls[1]!.resolve(ok(2));
  expect(await flushed).toBe(true);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(calls.length).toBe(2);
});

it("coalesces a debounce and a flush firing on the same tick", async () => {
  const { autosave, calls } = setup();
  autosave.change({ text: "A" });
  setTimeout(() => void autosave.flush(), 1000);
  await vi.advanceTimersByTimeAsync(1000);
  expect(calls.length).toBe(1);

  autosave.change({ text: "B" });
  autosave.change({ text: "C" });
  calls[0]!.resolve(ok(2));
  await vi.advanceTimersByTimeAsync(0);
  expect(calls.length).toBe(2);
  expect(calls[1]).toMatchObject({ doc: { text: "C" }, base: 2 });
  calls[1]!.resolve(ok(3));
  await vi.advanceTimersByTimeAsync(60_000);
  expect(calls.length).toBe(2);
});

it("does not auto-retry a second invalid edit", async () => {
  const { autosave, calls } = setup();
  autosave.change({ text: "A" });
  await vi.advanceTimersByTimeAsync(1000);
  calls[0]!.resolve(client);
  await vi.advanceTimersByTimeAsync(0);
  autosave.change({ text: "B" });
  await vi.advanceTimersByTimeAsync(1000);
  calls[1]!.resolve(client);
  await vi.advanceTimersByTimeAsync(60_000);

  expect(calls.length).toBe(2);
  expect(autosave.getState()).toMatchObject({
    status: "failed",
    retrying: false,
    error: "Caption is too long",
  });
});

it("does not resubmit a rejected document when a flush joined that save", async () => {
  const { autosave, calls } = setup();
  autosave.change({ text: "A" });
  await vi.advanceTimersByTimeAsync(1000);
  const flushed = autosave.flush();
  calls[0]!.resolve(client);
  await vi.advanceTimersByTimeAsync(0);
  calls[1]?.resolve(client);

  expect(await flushed).toBe(false);
  expect(calls.length).toBe(1);
});

it("stays paused when Keep mine has no server report to build on", async () => {
  const { autosave, calls } = setup();
  autosave.change({ text: "A" });
  await vi.advanceTimersByTimeAsync(1000);
  calls[0]!.resolve({
    ok: false,
    failure: { kind: "conflict", code: "VERSION_CONFLICT", report: null },
  });
  await vi.advanceTimersByTimeAsync(0);
  autosave.keepMine();
  await vi.advanceTimersByTimeAsync(60_000);

  expect(calls.length).toBe(1);
  expect(autosave.getState().status).toBe("conflict");
  expect(await autosave.flush()).toBe(false);
});

it.each(["draft", "signed"] as const)(
  "keeps an adopted %s report when an older save responds late",
  async (status) => {
    const { autosave, calls } = setup();
    autosave.change({ text: "A" });
    await vi.advanceTimersByTimeAsync(1000);
    autosave.acceptServer(report(5, status));
    calls[0]!.resolve(ok(2));
    await vi.advanceTimersByTimeAsync(0);

    expect(autosave.getState()).toMatchObject({
      version: 5,
      status: status === "signed" ? "signed" : "saved",
    });
    autosave.change({ text: "B" });
    await vi.advanceTimersByTimeAsync(1000);
    if (status === "signed") expect(calls.length).toBe(1);
    else expect(calls[1]!.base).toBe(5);
  },
);

it("sends the latest document once the request it replaces has landed", async () => {
  const { autosave, calls } = setup();
  autosave.change({ text: "Before adoption" });
  await vi.advanceTimersByTimeAsync(1000);

  autosave.acceptServer(report(5));
  autosave.change({ text: "After adoption" });
  calls[0]!.resolve(ok(2));
  await vi.advanceTimersByTimeAsync(5000);

  expect(autosave.getState().version).toBe(5);
  expect(calls).toHaveLength(2);
  expect(calls[1]).toMatchObject({ doc: { text: "After adoption" }, base: 5 });
});

it("shows an edit made after adoption as unsaved while the obsolete request is still out", async () => {
  const { autosave, calls } = setup();
  autosave.change({ text: "Before adoption" });
  await vi.advanceTimersByTimeAsync(1000);
  autosave.acceptServer(report(5));
  autosave.change({ text: "After adoption" });

  expect(autosave.getState().status).toBe("dirty");
  expect(autosave.hasUnsavedChanges()).toBe(true);
  expect(calls).toHaveLength(1);
});

it("sends only the newest edit after adopting a lost response of an older one", async () => {
  const { autosave, calls } = setup();
  autosave.change({ text: "A" });
  await vi.advanceTimersByTimeAsync(1000);
  calls[0]!.resolve(network);
  await vi.advanceTimersByTimeAsync(0);
  autosave.change({ text: "B" });
  await vi.advanceTimersByTimeAsync(2000);
  autosave.change({ text: "C" });
  calls[1]!.resolve({
    ok: false,
    failure: {
      kind: "conflict",
      code: "VERSION_CONFLICT",
      report: report(2, "draft", { text: "A" }),
    },
  });
  await vi.advanceTimersByTimeAsync(0);

  expect(calls.length).toBe(3);
  expect(calls[2]).toMatchObject({ doc: { text: "C" }, base: 2 });
  expect(autosave.getState().conflict).toBe(null);
});

it("enters a conflict reported outside autosave, such as a sign attempt", async () => {
  const { autosave, calls } = setup();
  const signed = report(4, "signed");
  autosave.change({ text: "A" });
  autosave.reportConflict("REPORT_SIGNED", signed);

  expect(autosave.getState()).toMatchObject({
    status: "conflict",
    conflict: { code: "REPORT_SIGNED", report: signed },
  });
  await vi.advanceTimersByTimeAsync(10_000);
  expect(calls.length).toBe(0);
});
