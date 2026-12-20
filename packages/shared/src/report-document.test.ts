import { expect, it } from "vitest";

import { exceedsJsonDepth, inspectReportDocument, reportDocumentSchema } from "./index.ts";

it("bounds JSON nesting before parsing the document", () => {
  let value: unknown = "leaf";
  for (let i = 0; i < 20; i++) value = { value };
  expect(exceedsJsonDepth(value)).toBe(false);
  expect(exceedsJsonDepth({ value })).toBe(true);
});

it("recognizes nested formatted text without treating captions as report text", () => {
  const imageId = "7d0f4c1e-2b3a-4c5d-8e9f-0a1b2c3d4e5f";
  const figure = { type: "keyImage", attrs: { imageId, caption: "  Example caption  " } };
  const formatted = {
    type: "orderedList",
    attrs: { start: 3 },
    content: [
      {
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: "Findings", marks: [{ type: "bold" }] }],
          },
        ],
      },
    ],
  };
  const doc = reportDocumentSchema.parse({ type: "doc", content: [formatted, figure] });
  expect(inspectReportDocument(doc)).toEqual({
    hasText: true,
    textLength: 8,
    images: [{ imageId, caption: "Example caption", path: ["content", 1, "attrs"] }],
  });
  expect(
    inspectReportDocument(reportDocumentSchema.parse({ type: "doc", content: [figure] })).hasText,
  ).toBe(false);
});

it("treats a report with only section headings as empty", () => {
  const heading = (text: string) => ({
    type: "heading",
    attrs: { level: 2 },
    content: [{ type: "text", text }],
  });
  const template = { type: "doc", content: [heading("Findings"), { type: "paragraph" }] };
  const written = {
    type: "doc",
    content: [
      heading("Findings"),
      { type: "paragraph", content: [{ type: "text", text: "Normal" }] },
    ],
  };

  expect(inspectReportDocument(reportDocumentSchema.parse(template)).hasText).toBe(false);
  expect(inspectReportDocument(reportDocumentSchema.parse(written)).hasText).toBe(true);
});

it.each([
  { type: "heading", attrs: { level: 1 } },
  { type: "unknown" },
  {
    type: "paragraph",
    content: [{ type: "text", text: "A", marks: [{ type: "bold", extra: true }] }],
  },
])("rejects unsupported or non-strict nodes", (node) => {
  expect(reportDocumentSchema.safeParse({ type: "doc", content: [node] }).success).toBe(false);
});
