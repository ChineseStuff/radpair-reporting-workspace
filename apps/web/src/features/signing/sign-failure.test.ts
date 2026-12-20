import { expect, it } from "vitest";

import { ApiError } from "../../api/client.ts";
import { signFailureAction } from "./sign-failure.ts";

const signed = { status: "signed", version: 3, content: { text: "other tab" } };

it("routes a report signed elsewhere to the conflict flow instead of replacing the text", () => {
  expect(
    signFailureAction(new ApiError(409, "REPORT_SIGNED", "Already signed", { report: signed })),
  ).toEqual({
    type: "signed-elsewhere",
    report: signed,
  });
});

it("points to the figure that needs a caption", () => {
  expect(
    signFailureAction(new ApiError(422, "CAPTION_REQUIRED", "Caption", { imageId: "image-1" })),
  ).toEqual({ type: "caption-required", imageId: "image-1" });
});

it("explains a concurrent edit and keeps the dialog open", () => {
  expect(
    signFailureAction(new ApiError(409, "VERSION_CONFLICT", "Conflict", { report: signed })),
  ).toEqual({
    type: "message",
    text: "This report was changed in another tab or window. Reload the page to review it before signing.",
  });
});

it("shows the server message for other errors, and a generic one for unknown failures", () => {
  expect(signFailureAction(new ApiError(422, "REPORT_EMPTY", "Write the report first"))).toEqual({
    type: "message",
    text: "Write the report first",
  });
  expect(signFailureAction(new Error("boom"))).toEqual({
    type: "message",
    text: "The report could not be signed. Try again.",
  });
});
