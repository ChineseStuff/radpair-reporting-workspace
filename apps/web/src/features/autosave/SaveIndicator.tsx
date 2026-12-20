import { CircleAlert, CircleCheck, CircleDot, GitMerge, Loader2, Lock } from "lucide-react";

import { formatRelativeTime } from "../../lib/format.ts";
import { Button } from "../../ui/Button.tsx";
import { Tooltip } from "../../ui/Tooltip.tsx";
import type { AutosaveState } from "./autosave.ts";

type Props = {
  state: AutosaveState;
  onRetry: () => void;
  onResolveConflict: () => void;
};

const iconClass = "size-4 shrink-0";

/** Rendered when the tooltip opens, so the relative time is current. */
function SavedAt({ iso }: { iso: string | null }) {
  return <>{iso ? `Saved ${formatRelativeTime(iso)}` : "Nothing to save yet"}</>;
}

/** One look per autosave state always an icon and text, never colour alone. */
export function SaveIndicator({ state, onRetry, onResolveConflict }: Props) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-8 flex-wrap items-center gap-2 text-sm"
    >
      {state.status === "saved" && (
        <Tooltip content={<SavedAt iso={state.lastSavedAt} />}>
          <span tabIndex={0} className="inline-flex items-center gap-1 rounded-sm text-success">
            <CircleCheck aria-hidden className={iconClass} />
            Saved
          </span>
        </Tooltip>
      )}
      {state.status === "dirty" && (
        <span className="inline-flex items-center gap-1 text-text-muted">
          <CircleDot aria-hidden className={iconClass} />
          Unsaved changes
        </span>
      )}
      {state.status === "saving" && (
        <span className="inline-flex items-center gap-1 text-text-muted">
          <Loader2 aria-hidden className={`${iconClass} animate-spin motion-reduce:animate-none`} />
          Saving…
        </span>
      )}
      {state.status === "failed" && (
        <>
          <span className="inline-flex items-center gap-1 font-medium text-danger">
            <CircleAlert aria-hidden className={iconClass} />
            Failed to save
          </span>
          <span className="text-text-muted">{state.error}</span>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </>
      )}
      {state.status === "conflict" && (
        <>
          <span className="inline-flex items-center gap-1 font-medium text-warning">
            <GitMerge aria-hidden className={iconClass} />
            Conflict
          </span>
          <Button variant="secondary" size="sm" onClick={onResolveConflict}>
            Resolve
          </Button>
        </>
      )}
      {state.status === "signed" && (
        <span className="inline-flex items-center gap-1 text-text-muted">
          <Lock aria-hidden className={iconClass} />
          Signed
        </span>
      )}
    </div>
  );
}
