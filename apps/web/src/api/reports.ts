import type { SaveFailure, SaveResult, ServerReport } from "../features/autosave/autosave.ts";
import { ApiError } from "./client.ts";

const reportUrl = (studyId: string) => `/api/studies/${encodeURIComponent(studyId)}/report`;

// a save that takes longer than this is treated as a network error.
const SAVE_TIMEOUT_MS = 15_000;

function toFailure(status: number, body: unknown): SaveFailure {
  const error = (
    body as { error?: { code?: string; message?: string; details?: { report?: ServerReport } } }
  )?.error;
  if (status === 409 && (error?.code === "VERSION_CONFLICT" || error?.code === "REPORT_SIGNED")) {
    return { kind: "conflict", code: error.code, report: error.details?.report ?? null };
  }
  // A 5xx, or a proxy error page without our JSON shape.
  if (status >= 500 || !error) return { kind: "server" };

  return { kind: "client", message: error.message ?? `Request failed with status ${status}` };
}

export async function saveReport(
  studyId: string,
  content: unknown,
  baseVersion: number,
  { injectFault = false } = {},
): Promise<SaveResult> {
  let response: Response;
  try {
    response = await fetch(reportUrl(studyId), {
      method: "PUT",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(injectFault && { "x-fault-injection": "fail-save" }),
      },
      body: JSON.stringify({ content, baseVersion }),
      signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
    });
  } catch {
    // Offline, DNS failure or timeout.
    return { ok: false, failure: { kind: "network" } };
  }
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) return { ok: false, failure: toFailure(response.status, body) };
  const { version, updatedAt } = body as { version: number; updatedAt: string };

  return { ok: true, version, updatedAt };
}

/** Signs the report;  ApiError for eveery non-2xx response. */
export async function signReport(studyId: string, baseVersion: number): Promise<ServerReport> {
  let response: Response;
  try {
    response = await fetch(`${reportUrl(studyId)}/sign`, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ baseVersion }),
      signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Can't reach the server.");
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      response.status,
      body?.error?.code ?? "UNKNOWN",
      body?.error?.message ?? `Request failed with status ${response.status}`,
      body?.error?.details ?? {},
    );
  }

  return body as ServerReport;
}
