import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createAutosave,
  type SaveFailure,
  type SaveResult,
  type ServerReport,
} from "./autosave.ts";

type Call = { doc: unknown; baseVersion: number; resolve: (result: SaveResult) => void };

/** A save function whose requests stay pending until the test resolves them. */
function fakeServer() {
  const calls: Call[] = [];
  const save = vi.fn(
    (doc: unknown, baseVersion: number) =>
      new Promise<SaveResult>((resolve) => calls.push({ doc, baseVersion, resolve })),
  );

  return { calls, save };
}

const ok = (version: number): SaveResult => ({
  ok: true,
  version,
  updatedAt: `2026-12-20T10:00:0${version}.000Z`,
});
const fail = (failure: SaveFailure): SaveResult => ({ ok: false, failure });
const report = (
  version: number,
  content: unknown,
  status: "draft" | "signed" = "draft",
): ServerReport => ({
  status,
  content,
  version,
  updatedAt: "2026-12-20T09:00:00.000Z",
  signedAt: null,
  signedBy: null,
});

async function settle() {
  // Lets resolved save promises run their handlers.
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("autosave", () => {
  it("saves 1 s after typing stops, then reports Saved with the new version", async () => {
    const server = fakeServer();
    const autosave = createAutosave({ initialVersion: 0, save: server.save });

    autosave.change({ text: "a" });
    expect(autosave.getState().status).toBe("dirty");
    await vi.advanceTimersByTimeAsync(999);
    expect(server.save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(server.save).toHaveBeenCalledWith({ text: "a" }, 0);
    expect(autosave.getState().status).toBe("saving");

    server.calls[0]!.resolve(ok(1));
    await settle();
    expect(autosave.getState()).toMatchObject({ status: "saved", version: 1 });
  });

  it("saves at least every 5 s during continuous typing", async () => {
    const server = fakeServer();
    const autosave = createAutosave({ initialVersion: 0, save: server.save });

    for (let ms = 0; ms < 4900; ms += 500) {
      autosave.change({ text: String(ms) });
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(server.save).toHaveBeenCalledTimes(1);
  });

  it("keeps one request in flight and sends only the latest document once it returns", async () => {
    const server = fakeServer();
    const autosave = createAutosave({ initialVersion: 0, save: server.save });

    autosave.change({ text: "A" });
    await vi.advanceTimersByTimeAsync(1000);
    autosave.change({ text: "B" });
    autosave.change({ text: "C" });
    await vi.advanceTimersByTimeAsync(6000);
    expect(server.save).toHaveBeenCalledTimes(1);

    server.calls[0]!.resolve(ok(1));
    await settle();
    expect(server.save).toHaveBeenCalledTimes(2);
    expect(server.calls[1]).toMatchObject({ doc: { text: "C" }, baseVersion: 1 });
    expect(server.save.mock.calls.map(([doc]) => doc)).not.toContainEqual({ text: "B" });
  });

  it("retries network failures with 2, 4, 8, 16 and at most 30 s backoff, then saves", async () => {
    const server = fakeServer();
    const autosave = createAutosave({ initialVersion: 0, save: server.save });

    autosave.change({ text: "a" });
    await vi.advanceTimersByTimeAsync(1000);
    const delays: number[] = [];
    for (let attempt = 0; attempt < 6; attempt++) {
      server.calls.at(-1)!.resolve(fail({ kind: "network" }));
      await settle();
      expect(autosave.getState()).toMatchObject({
        status: "failed",
        error: "Can't reach the server, retrying…",
        retrying: true,
      });
      const before = server.save.mock.calls.length;
      let waited = 0;
      while (server.save.mock.calls.length === before) {
        await vi.advanceTimersByTimeAsync(1000);
        waited += 1000;
      }
      delays.push(waited);
    }
    expect(delays).toEqual([2000, 4000, 8000, 16000, 30000, 30000]);
    expect(server.calls.at(-1)!.doc).toEqual({ text: "a" });

    server.calls.at(-1)!.resolve(ok(1));
    await settle();
    expect(autosave.getState()).toMatchObject({ status: "saved", error: null, version: 1 });
  });

  it("explains a server error and retries it", async () => {
    const server = fakeServer();
    const autosave = createAutosave({ initialVersion: 0, save: server.save });

    autosave.change({ text: "a" });
    await vi.advanceTimersByTimeAsync(1000);
    server.calls[0]!.resolve(fail({ kind: "server" }));
    await settle();
    expect(autosave.getState().error).toBe("Server error, retrying…");
    await vi.advanceTimersByTimeAsync(2000);
    expect(server.save).toHaveBeenCalledTimes(2);
  });

  it("shows a 4xx message without retrying, and saves again on the next edit", async () => {
    const server = fakeServer();
    const autosave = createAutosave({ initialVersion: 0, save: server.save });

    autosave.change({ text: "a" });
    await vi.advanceTimersByTimeAsync(1000);
    server.calls[0]!.resolve(fail({ kind: "client", message: "Caption is too long" }));
    await settle();
    expect(autosave.getState()).toMatchObject({
      status: "failed",
      error: "Caption is too long",
      retrying: false,
    });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(server.save).toHaveBeenCalledTimes(1);

    autosave.change({ text: "ab" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(server.calls[1]).toMatchObject({ doc: { text: "ab" }, baseVersion: 0 });
  });

  it("keeps showing the outage while typing, and the retry sends the latest document", async () => {
    const server = fakeServer();
    const autosave = createAutosave({ initialVersion: 0, save: server.save });

    autosave.change({ text: "a" });
    await vi.advanceTimersByTimeAsync(1000);
    server.calls[0]!.resolve(fail({ kind: "network" }));
    await settle();
    autosave.change({ text: "ab" });
    expect(autosave.getState().status).toBe("failed");
    await vi.advanceTimersByTimeAsync(2000);
    expect(server.calls[1]!.doc).toEqual({ text: "ab" });
  });

  it("pauses on a version conflict until the user keeps their version", async () => {
    const server = fakeServer();
    const autosave = createAutosave({ initialVersion: 1, save: server.save });
    const theirs = report(2, { text: "other tab" });

    autosave.change({ text: "mine" });
    await vi.advanceTimersByTimeAsync(1000);
    server.calls[0]!.resolve(fail({ kind: "conflict", code: "VERSION_CONFLICT", report: theirs }));
    await settle();
    expect(autosave.getState()).toMatchObject({
      status: "conflict",
      conflict: { code: "VERSION_CONFLICT", report: theirs },
    });

    autosave.change({ text: "mine, edited" });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(server.save).toHaveBeenCalledTimes(1);

    autosave.keepMine();
    expect(server.calls[1]).toMatchObject({ doc: { text: "mine, edited" }, baseVersion: 2 });
    server.calls[1]!.resolve(ok(3));
    await settle();
    expect(autosave.getState()).toMatchObject({ status: "saved", version: 3, conflict: null });
  });

  it("adopts the server version silently when a lost response already saved this document", async () => {
    const server = fakeServer();
    const autosave = createAutosave({ initialVersion: 0, save: server.save });

    autosave.change({ b: 1, a: { d: 2, c: 3 } });
    await vi.advanceTimersByTimeAsync(1000);
    // The request timed out, but the server had written it.
    server.calls[0]!.resolve(fail({ kind: "network" }));
    await settle();
    await vi.advanceTimersByTimeAsync(2000);
    // JSONB returns keys in another order.
    const stored = report(1, { a: { c: 3, d: 2 }, b: 1 });
    server.calls[1]!.resolve(fail({ kind: "conflict", code: "VERSION_CONFLICT", report: stored }));
    await settle();
    expect(autosave.getState()).toMatchObject({ status: "saved", version: 1, conflict: null });
    expect(server.save).toHaveBeenCalledTimes(2);
  });

  it("re-sends newer edits on top of a lost response it adopted", async () => {
    const server = fakeServer();
    const autosave = createAutosave({ initialVersion: 0, save: server.save });

    autosave.change({ text: "A" });
    await vi.advanceTimersByTimeAsync(1000);
    server.calls[0]!.resolve(fail({ kind: "network" }));
    await settle();
    autosave.change({ text: "B" });
    await vi.advanceTimersByTimeAsync(2000);
    server.calls[1]!.resolve(
      fail({ kind: "conflict", code: "VERSION_CONFLICT", report: report(1, { text: "A" }) }),
    );
    await settle();
    expect(server.calls[2]).toMatchObject({ doc: { text: "B" }, baseVersion: 1 });
  });

  it("stops on a signed report and loads it when the user accepts", async () => {
    const server = fakeServer();
    const autosave = createAutosave({ initialVersion: 1, save: server.save });
    const signed = report(2, { text: "signed" }, "signed");

    autosave.change({ text: "mine" });
    await vi.advanceTimersByTimeAsync(1000);
    server.calls[0]!.resolve(fail({ kind: "conflict", code: "REPORT_SIGNED", report: signed }));
    await settle();
    expect(autosave.getState().conflict?.code).toBe("REPORT_SIGNED");

    autosave.acceptServer(signed);
    expect(autosave.getState()).toMatchObject({ status: "signed", version: 2, conflict: null });
    autosave.change({ text: "ignored" });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(server.save).toHaveBeenCalledTimes(1);
  });

  it("flushes pending changes immediately and reports whether they were saved", async () => {
    const server = fakeServer();
    const autosave = createAutosave({ initialVersion: 0, save: server.save });

    expect(await autosave.flush()).toBe(true);
    autosave.change({ text: "a" });
    const saved = autosave.flush();
    expect(server.save).toHaveBeenCalledTimes(1);
    server.calls[0]!.resolve(ok(1));
    expect(await saved).toBe(true);
    expect(autosave.hasUnsavedChanges()).toBe(false);

    autosave.change({ text: "b" });
    const failed = autosave.flush();
    server.calls[1]!.resolve(fail({ kind: "client", message: "Rejected" }));
    await settle();
    server.calls[2]?.resolve(fail({ kind: "client", message: "Rejected" }));
    expect(await failed).toBe(false);
    expect(autosave.hasUnsavedChanges()).toBe(true);
  });

  it("waits for a save already in flight before flushing the latest edits", async () => {
    const server = fakeServer();
    const autosave = createAutosave({ initialVersion: 0, save: server.save });

    autosave.change({ text: "A" });
    await vi.advanceTimersByTimeAsync(1000);
    autosave.change({ text: "B" });
    const flushed = autosave.flush();
    expect(server.save).toHaveBeenCalledTimes(1);
    server.calls[0]!.resolve(ok(1));
    await settle();
    expect(server.calls[1]).toMatchObject({ doc: { text: "B" }, baseVersion: 1 });
    server.calls[1]!.resolve(ok(2));
    expect(await flushed).toBe(true);
  });

  it("does not save a signed report", async () => {
    const server = fakeServer();
    const autosave = createAutosave({ initialVersion: 2, signed: true, save: server.save });

    autosave.change({ text: "a" });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(server.save).not.toHaveBeenCalled();
    expect(autosave.getState().status).toBe("signed");
  });
});
