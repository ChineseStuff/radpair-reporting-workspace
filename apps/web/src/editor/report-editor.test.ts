import { getSchema } from "@tiptap/core";
import { expect, it } from "vitest";

import { reportDocumentSchema } from "@radpair/shared";

import { reportExtensions, reportTemplate } from "./report-editor.ts";

const schema = getSchema(reportExtensions([]));
const roundTrip = (input: unknown) => schema.nodeFromJSON(input).toJSON();
const paragraph = { type: "paragraph", content: [{ type: "text", text: "Example" }] };

it("creates a server-valid report with the four requested template sections", () => {
  const result = reportDocumentSchema.parse(roundTrip(reportTemplate));
  expect(result.content).toEqual(
    ["Clinical history", "Technique", "Findings", "Impression"].flatMap((title) => [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: title }] },
      { type: "paragraph" },
    ]),
  );
});

it("round-trips supported formatting and figures through the strict API schema", () => {
  const input = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Details" }] },
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Formatted",
            marks: [{ type: "bold" }, { type: "italic" }, { type: "underline" }],
          },
        ],
      },
      {
        type: "orderedList",
        attrs: { start: 2 },
        content: [{ type: "listItem", content: [paragraph] }],
      },
      { type: "bulletList", content: [{ type: "listItem", content: [paragraph] }] },
      {
        type: "keyImage",
        attrs: { imageId: "7d0f4c1e-2b3a-4c5d-8e9f-0a1b2c3d4e5f", caption: "Example" },
      },
    ],
  };
  expect(reportDocumentSchema.parse(roundTrip(input))).toEqual(input);
});

it("does not enable nodes or marks the API rejects", () => {
  expect(Object.keys(schema.nodes).sort()).toEqual(
    [
      "doc",
      "paragraph",
      "heading",
      "bulletList",
      "orderedList",
      "listItem",
      "text",
      "hardBreak",
      "keyImage",
    ].sort(),
  );
  expect(Object.keys(schema.marks).sort()).toEqual(["bold", "italic", "underline"]);
});
