import type { Editor } from "@tiptap/react";
import { CircleCheck, TriangleAlert } from "lucide-react";

import type { LateralityIssue } from "@radpair/shared";

import { Button } from "../../ui/Button.tsx";
import { currentLateralityIssues, lateralityIssueKey } from "./useLateralityIssues.ts";

type Props = {
  editor: Editor;
  study: { laterality: string; bodyPart: string };
  issues: LateralityIssue[];
};

/** Non-blocking laterality warnings under the editor. "Show" selects the word. */
export function LateralityPanel({ editor, study, issues }: Props) {
  function show(shown: LateralityIssue) {
    // The displayed list is delayed; select the word where it is now, if it is still there.
    const key = lateralityIssueKey(shown);
    const issue = currentLateralityIssues(editor, study).find((i) => lateralityIssueKey(i) === key);
    if (!issue) return;
    editor
      .chain()
      .focus()
      .setTextSelection({ from: issue.from, to: issue.to })
      .scrollIntoView()
      .run();
  }

  return (
    <section
      aria-label="Laterality check"
      aria-live="polite"
      className={
        issues.length > 0
          ? "shrink-0 rounded-md border border-warning bg-warning-subtle p-3 text-sm"
          : "shrink-0 rounded-md border border-border bg-surface px-3 py-2 text-sm text-text-muted"
      }
    >
      {issues.length === 0 ? (
        <p className="flex items-center gap-2">
          <CircleCheck aria-hidden className="size-4 shrink-0 text-success" />
          Laterality check: no left/right issues found.
        </p>
      ) : (
        <>
          <h3 className="flex items-center gap-2 font-medium text-warning">
            <TriangleAlert aria-hidden className="size-4 shrink-0" />
            Laterality check: {issues.length} {issues.length === 1 ? "warning" : "warnings"}
          </h3>
          <ul className="mt-2 grid max-h-32 gap-1 overflow-y-auto">
            {issues.map((issue) => (
              <li
                key={lateralityIssueKey(issue)}
                className="flex items-center justify-between gap-3"
              >
                <span>{issue.message}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Show "${issue.term}" in ${issue.section}`}
                  onClick={() => show(issue)}
                >
                  Show
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** The same warnings, read-only, for the sign confirmation (spec §7). */
export function LateralityWarnings({ issues }: { issues: LateralityIssue[] }) {
  if (issues.length === 0) return null;

  return (
    <div role="alert" className="rounded-sm border border-warning bg-warning-subtle p-3 text-sm">
      <p className="flex items-center gap-2 font-medium text-warning">
        <TriangleAlert aria-hidden className="size-4 shrink-0" />
        Check laterality before signing
      </p>
      <ul className="mt-2 list-disc pl-5">
        {issues.map((issue) => (
          <li key={lateralityIssueKey(issue)}>{issue.message}</li>
        ))}
      </ul>
    </div>
  );
}
