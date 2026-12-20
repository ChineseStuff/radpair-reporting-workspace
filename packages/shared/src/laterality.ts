import type { z } from "zod";

import type { reportDocumentSchema } from "./report-document.ts";

type ReportDocument = z.infer<typeof reportDocumentSchema>;
type DocNode = ReportDocument["content"][number];
type Side = "left" | "right" | "bilateral";

export type LateralityIssue = {
  code: "STUDY_MISMATCH" | "SECTION_MISMATCH";
  /** The first mention as written, for example "Rt". */
  term: string;
  side: "left" | "right";
  section: string;
  message: string;
  /** ProseMirror range of the first mention, so the editor can select it. */
  from: number;
  to: number;
};

type Mention = { term: string; side: Side; section: string; from: number; to: number };

const SIDE_WORD = /\b(left|right|bilateral|bilaterally|lt|rt|l|r)\b/gi;
// Clause boundaries stop a negation from reaching a later mention ("No fracture. Right ...").
const CLAUSE_BREAK = /[.;:!?,\n]|\b(?:and|but|however)\b/gi;
const NEGATION = /\b(?:no|not|without|negative for)\b/i;

function sideOf(word: string): Side | null {
  const lower = word.toLowerCase();
  // A lowercase single letter is far more often prose than an abbreviation.
  if (lower.length === 1 && word === lower) return null;
  if (lower.startsWith("b")) return "bilateral";

  return lower.startsWith("l") ? "left" : "right";
}

/** True when one of the three words before `index`, in the same clause, is a negation. */
function isNegated(text: string, index: number) {
  const before = text.slice(0, index);
  const clauseStart = Math.max(
    0,
    ...[...before.matchAll(CLAUSE_BREAK)].map((m) => m.index + m[0].length),
  );
  const words = before.slice(clauseStart).trim().split(/\s+/).slice(-3).join(" ");

  return NEGATION.test(words);
}

/**
 * Collects every non-negated side mention with its section (the latest heading) and its
 * ProseMirror position. Positions follow ProseMirror's rules: a non-leaf node adds one
 * token on each side, a text character or a leaf node (hard break, key image) adds one.
 */
function collectMentions(doc: ReportDocument): Mention[] {
  const mentions: Mention[] = [];
  let section = "the report";
  let pos = 0;

  function visit(node: DocNode) {
    if (node.type === "keyImage") {
      pos += 1;
    } else if (node.type === "paragraph" || node.type === "heading") {
      const start = pos + 1;
      // A hard break is one position, kept as a newline so it also ends a clause.
      const text = (node.content ?? [])
        .map((child) => (child.type === "text" ? child.text : "\n"))
        .join("");
      pos += text.length + 2;
      if (node.type === "heading") section = text.trim() || section;
      for (const match of text.matchAll(SIDE_WORD)) {
        const side = sideOf(match[0]);
        if (!side || isNegated(text, match.index)) continue;
        const from = start + match.index;
        mentions.push({ term: match[0], side, section, from, to: from + match[0].length });
      }
    } else {
      // A list and each of its items add one position on each side.
      pos += 1;
      for (const item of node.content) {
        pos += 1;
        item.content.forEach(visit);
        pos += 1;
      }
      pos += 1;
    }
  }
  doc.content.forEach(visit);

  return mentions;
}

const FINDINGS = /findings/i;
const IMPRESSION = /impression|conclusion/i;
// The history may legitimately mention the other side ("prior right knee replacement").
const UNCHECKED = /history|comparison|indication/i;

/**
 * Deterministic, model-free laterality check (spec §9). Compares the side words in the
 * report with the study's laterality, and the Impression with the Findings. Repeated
 * mentions of the same side in the same section become one issue.
 */
export function checkLaterality(
  study: { laterality: string; bodyPart: string },
  doc: ReportDocument,
): LateralityIssue[] {
  const mentions = collectMentions(doc);
  const groups = new Map<string, { issue: LateralityIssue; count: number }>();

  function add(code: LateralityIssue["code"], mention: Mention, reason: string) {
    const side = mention.side as "left" | "right";
    const key = `${code}|${mention.section}|${side}`;
    const group = groups.get(key);
    if (group) {
      group.count += 1;

      return;
    }
    const { term, section, from, to } = mention;
    const message = `"${term}" in ${section}, but ${reason}.`;
    groups.set(key, { issue: { code, term, side, section, message, from, to }, count: 1 });
  }

  const studySide =
    study.laterality === "left" || study.laterality === "right" ? study.laterality : null;
  const flagged = new Set<Mention>();
  if (studySide) {
    const subject = [studySide.toUpperCase(), study.bodyPart.toLowerCase()]
      .filter(Boolean)
      .join(" ");
    for (const mention of mentions) {
      if (mention.side === "bilateral" || mention.side === studySide) continue;
      if (UNCHECKED.test(mention.section)) continue;
      flagged.add(mention);
      add("STUDY_MISMATCH", mention, `this is a ${subject} study`);
    }
  }

  const findingSides = new Set(mentions.filter((m) => FINDINGS.test(m.section)).map((m) => m.side));
  if (findingSides.size > 0 && !findingSides.has("bilateral")) {
    const named = [...findingSides].join(" and ");
    for (const mention of mentions) {
      if (!IMPRESSION.test(mention.section) || flagged.has(mention)) continue;
      if (mention.side === "bilateral" || findingSides.has(mention.side)) continue;
      add("SECTION_MISMATCH", mention, `Findings only mention ${named}`);
    }
  }

  return [...groups.values()].map(({ issue, count }) =>
    count > 1 ? { ...issue, message: `${issue.message} (${count} mentions)` } : issue,
  );
}
