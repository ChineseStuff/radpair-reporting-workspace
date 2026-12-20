import { ApiError } from "../../api/client.ts";
import type { ServerReport } from "../autosave/autosave.ts";

export type SignFailureAction =
  | { type: "caption-required"; imageId: string }
  | { type: "signed-elsewhere"; report: ServerReport }
  | { type: "message"; text: string };

/** What the sign dialog does with a failed POST /sign. */
export function signFailureAction(failure: unknown): SignFailureAction {
  const error = failure instanceof ApiError ? failure : null;
  if (error?.code === "CAPTION_REQUIRED") {
    return { type: "caption-required", imageId: String(error.details.imageId) };
  }
  if (error?.code === "REPORT_SIGNED" && error.details.report) {
    // Never replace the local text here: the conflict dialog copies it first, and asks.
    return { type: "signed-elsewhere", report: error.details.report as ServerReport };
  }
  if (error?.code === "VERSION_CONFLICT") {
    return {
      type: "message",
      text: "This report was changed in another tab or window. Reload the page to review it before signing.",
    };
  }

  return { type: "message", text: error?.message ?? "The report could not be signed. Try again." };
}
