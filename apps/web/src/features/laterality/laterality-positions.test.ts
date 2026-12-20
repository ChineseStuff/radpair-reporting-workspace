import { getSchema } from "@tiptap/core";
import { expect, it } from "vitest";

import { checkLaterality, reportDocumentSchema } from "@radpair/shared";

import { reportExtensions } from "../../editor/report-editor.ts";

const schema = getSchema(reportExtensions([]));
const text = (value: string) => ({ type: "text", text: value });
const heading = (value: string) => ({
  type: "heading",
  attrs: { level: 2 },
  content: [text(value)],
});

it("returns ranges that select the exact word in the editor document", () => {
  const json = {
    type: "doc",
    content: [
      heading("Findings"),
      {
        type: "paragraph",
        content: [text("Left knee"), { type: "hardBreak" }, text("Rt effusion")],
      },
      {
        type: "keyImage",
        attrs: { imageId: "6f0b8a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b", caption: "Right AP" },
      },
      {
        type: "bulletList",
        content: [
          {
            type: "listItem",
            content: [
              { type: "paragraph", content: [text("Nothing")] },
              {
                type: "orderedList",
                content: [
                  {
                    type: "listItem",
                    content: [{ type: "paragraph", content: [text("No left; right tear")] }],
                  },
                ],
              },
            ],
          },
        ],
      },
      heading("Impression"),
      { type: "paragraph", content: [text("Bilateral, see right")] },
    ],
  };
  const doc = schema.nodeFromJSON(json);
  const issues = checkLaterality(
    { laterality: "none", bodyPart: "Knee" },
    reportDocumentSchema.parse(doc.toJSON()),
  );
  const study = checkLaterality(
    { laterality: "left", bodyPart: "Knee" },
    reportDocumentSchema.parse(doc.toJSON()),
  );

  expect(issues).toEqual([]);
  expect(study.map((issue) => [issue.section, doc.textBetween(issue.from, issue.to)])).toEqual([
    ["Findings", "Rt"],
    ["Impression", "right"],
  ]);
});
