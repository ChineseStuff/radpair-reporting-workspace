import { afterEach, expect, it, vi } from "vitest";

import { saveReport } from "./reports.ts";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const respond = (body: string, status: number) =>
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status })));

it.each([
  ["VERSION_CONFLICT", "draft"],
  ["REPORT_SIGNED", "signed"],
] as const)("maps 409 %s to a conflict carrying the server report", async (code, status) => {
  const report = { status, version: 9, content: { text: "server" } };
  respond(JSON.stringify({ error: { code, message: "Conflict", details: { report } } }), 409);

  expect(await saveReport("study", {}, 1)).toEqual({
    ok: false,
    failure: { kind: "conflict", code, report },
  });
});

it.each([400, 404, 413, 415, 422])(
  "keeps the server message for %i, without retrying",
  async (status) => {
    respond(JSON.stringify({ error: { message: "Exact error" } }), status);

    expect(await saveReport("study", {}, 1)).toEqual({
      ok: false,
      failure: { kind: "client", message: "Exact error" },
    });
  },
);

it.each([500, 502, 503])("treats a non-JSON %i as a retryable server error", async (status) => {
  respond("<html>proxy failure</html>", status);

  expect(await saveReport("study", {}, 1)).toEqual({ ok: false, failure: { kind: "server" } });
});

it("times out after 15 s and treats a timeout as a network error", async () => {
  const timeout = vi.spyOn(AbortSignal, "timeout");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("timeout", "TimeoutError")));

  expect(await saveReport("study", {}, 1)).toEqual({ ok: false, failure: { kind: "network" } });
  expect(timeout).toHaveBeenCalledWith(15_000);
});
