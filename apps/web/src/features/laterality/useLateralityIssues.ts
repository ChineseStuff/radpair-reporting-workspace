import { useEditorState, type Editor } from "@tiptap/react";
import { useEffect, useState } from "react";

import { checkLaterality, reportDocumentSchema, type LateralityIssue } from "@radpair/shared";

type LateralityStudy = { laterality: string; bodyPart: string };

const NONE: LateralityIssue[] = [];
/** Long enough to skip half-typed words ("R" before "Rib"), short enough to feel live. */
export const LATERALITY_DELAY_MS = 500;

/** Checks the editor's current document. Cheap: one pass over the text. */
export function currentLateralityIssues(editor: Editor, study: LateralityStudy) {
  const doc = reportDocumentSchema.safeParse(editor.getJSON());

  return doc.success ? checkLaterality(study, doc.data) : NONE;
}

/** Stable identity of a warning, so a fresh check can find the one the user clicked. */
export const lateralityIssueKey = (issue: LateralityIssue) =>
  `${issue.code}|${issue.section}|${issue.side}`;

/**
 * Warnings to display, updated once the text has been still for a moment, so the panel
 * does not flash while a word is half typed. Their positions may be stale: act on a fresh
 * `currentLateralityIssues` instead.
 */
export function useLateralityIssues(editor: Editor | null, study: LateralityStudy) {
  // The default deep comparison keeps the same array while the result is unchanged.
  const current =
    useEditorState({
      editor,
      selector: ({ editor }) => (editor ? currentLateralityIssues(editor, study) : NONE),
    }) ?? NONE;
  const [shown, setShown] = useState<LateralityIssue[] | null>(null);

  useEffect(() => {
    if (!editor) return;
    // The first result (the saved report on load) shows at once; later ones wait.
    setShown((previous) => previous ?? current);
    const timer = setTimeout(() => setShown(current), LATERALITY_DELAY_MS);

    return () => clearTimeout(timer);
  }, [editor, current]);

  return shown ?? NONE;
}
