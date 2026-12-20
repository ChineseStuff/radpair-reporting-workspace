import { describe, expect, it } from "vitest";

import { checkLaterality, type LateralityIssue } from "./laterality.ts";
import { reportDocumentSchema } from "./report-document.ts";

type Sections = Record<string, string[]>;

/** Builds a report with one H2 per section and one paragraph per line. */
function report(sections: Sections) {
  return reportDocumentSchema.parse({
    type: "doc",
    content: Object.entries(sections).flatMap(([title, lines]) => [
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: title }] },
      ...lines.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })),
    ]),
  });
}

const leftKnee = { laterality: "left", bodyPart: "Knee" };
const chest = { laterality: "none", bodyPart: "Chest" };
const hips = { laterality: "bilateral", bodyPart: "Hip" };

const messages = (issues: LateralityIssue[]) => issues.map((issue) => issue.message);

describe("checkLaterality", () => {
  it.each<[string, { laterality: string; bodyPart: string }, Sections, string[]]>([
    [
      "flags the opposite side against the study",
      leftKnee,
      { Findings: ["Right medial joint space narrowing."] },
      ['"Right" in Findings, but this is a LEFT knee study.'],
    ],
    [
      "accepts the matching side",
      leftKnee,
      { Findings: ["Left medial joint space narrowing."], Impression: ["Left knee OA."] },
      [],
    ],
    [
      "matches abbreviations as whole words",
      leftKnee,
      { Findings: ["Rt. lateral meniscus tear.", "R patellar tilt."] },
      ['"Rt" in Findings, but this is a LEFT knee study. (2 mentions)'],
    ],
    [
      "ignores words that only contain a side",
      leftKnee,
      { Findings: ["Bright marrow signal, leftover fragments, L4 and Rheumatoid change."] },
      [],
    ],
    ["ignores lowercase single letters", leftKnee, { Findings: ["Effusion r/o infection."] }, []],
    [
      "ignores simple negations",
      leftKnee,
      {
        Findings: [
          "No right-sided effusion.",
          "No evidence of right knee involvement.",
          "Negative for right patellar fracture.",
          "Without right sided change.",
        ],
      },
      [],
    ],
    [
      "does not carry a negation past a clause boundary",
      leftKnee,
      { Findings: ["No fracture. Right joint effusion.", "No effusion, but right tear."] },
      ['"Right" in Findings, but this is a LEFT knee study. (2 mentions)'],
    ],
    [
      "skips the clinical history, which may mention the other side",
      leftKnee,
      { "Clinical history": ["Prior right knee replacement."], Findings: ["Left knee normal."] },
      [],
    ],
    [
      "checks every other section, including Impression",
      leftKnee,
      { Findings: ["Left joint effusion."], Impression: ["Right knee effusion."] },
      ['"Right" in Impression, but this is a LEFT knee study.'],
    ],
    [
      "flags an Impression side that Findings never mention",
      chest,
      { Findings: ["Left lower lobe consolidation."], Impression: ["Right lower lobe pneumonia."] },
      ['"Right" in Impression, but Findings only mention left.'],
    ],
    [
      "accepts an Impression side that Findings also mention",
      chest,
      { Findings: ["Left and right pleural effusions."], Impression: ["Right pleural effusion."] },
      [],
    ],
    [
      "treats bilateral findings as covering both sides",
      chest,
      { Findings: ["Bilateral pleural effusions."], Impression: ["Larger on the right."] },
      [],
    ],
    [
      "does not compare when Findings mention no side",
      chest,
      { Findings: ["Clear lungs."], Impression: ["Right upper lobe nodule."] },
      [],
    ],
    [
      "does not check the study side for bilateral studies",
      hips,
      { Findings: ["Right hip osteoarthritis."], Impression: ["Right hip OA."] },
      [],
    ],
    [
      "ignores negated mentions when comparing Findings and Impression",
      chest,
      { Findings: ["Left effusion.", "No right effusion."], Impression: ["Right effusion."] },
      ['"Right" in Impression, but Findings only mention left.'],
    ],
  ])("%s", (_name, study, sections, expected) => {
    expect(messages(checkLaterality(study, report(sections)))).toEqual(expected);
  });

  it("matches section names case-insensitively and reports the section as written", () => {
    const issues = checkLaterality(leftKnee, report({ FINDINGS: ["right effusion"] }));
    expect(messages(issues)).toEqual(['"right" in FINDINGS, but this is a LEFT knee study.']);
  });

  it("checks text that comes before any heading", () => {
    const doc = reportDocumentSchema.parse({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Right knee." }] }],
    });
    expect(messages(checkLaterality(leftKnee, doc))).toEqual([
      '"Right" in the report, but this is a LEFT knee study.',
    ]);
  });

  it("finds sides inside lists and returns the document range of the first mention", () => {
    const doc = reportDocumentSchema.parse({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Findings" }] },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "paragraph",
                  content: [
                    { type: "text", text: "Mild " },
                    { type: "text", text: "right", marks: [{ type: "bold" }] },
                    { type: "hardBreak" },
                    { type: "text", text: "effusion" },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });
    // heading 0..10, bulletList opens at 10, listItem at 11, paragraph at 12, text at 13.
    expect(checkLaterality(leftKnee, doc)).toEqual([
      expect.objectContaining({ code: "STUDY_MISMATCH", side: "right", from: 18, to: 23 }),
    ]);
  });
});
