import type { Editor } from "@tiptap/react";
import { useState } from "react";

import { Button } from "../../ui/Button.tsx";
import {
  Dialog,
  DialogActions,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "../../ui/Dialog.tsx";
import type { AutosaveState, ServerReport } from "./autosave.ts";

/** Copies this tab's text, figure captions included, before it is replaced. */
export async function copyReportText(editor: Editor): Promise<boolean> {
  const text = editor.getText({
    blockSeparator: "\n\n",
    textSerializers: {
      keyImage: ({ node }) => `[Key image: ${node.attrs.caption || "no caption"}]`,
    },
  });
  try {
    await navigator.clipboard.writeText(text);

    return true;
  } catch {
    return false;
  }
}

type Props = {
  editor: Editor;
  conflict: NonNullable<AutosaveState["conflict"]>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onKeepMine: () => void;
  /** Replaces this tab's document with the server copy. */
  onUseServer: (report: ServerReport, copied: boolean) => void;
};

/** nothing is overwritten without an explicit choice. */
export function ConflictDialog({
  editor,
  conflict,
  open,
  onOpenChange,
  onKeepMine,
  onUseServer,
}: Props) {
  const [copyFailed, setCopyFailed] = useState(false);
  // While the clipboard copy runs, no other choice can start, so two choices never overlap.
  const [busy, setBusy] = useState(false);
  const signed = conflict.code === "REPORT_SIGNED";
  const { report } = conflict;

  async function useServer() {
    if (!report || busy) return;
    setBusy(true);
    const copied = await copyReportText(editor);
    setBusy(false);
    // If the clipboard is unavailable, the user sees why and has to confirm a second time.
    if (!copied && !copyFailed) {
      setCopyFailed(true);

      return;
    }
    onUseServer(report, copied);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent layout="card">
        <DialogTitle>
          {signed
            ? "This report was signed in another tab or window"
            : "This report was changed in another tab or window"}
        </DialogTitle>
        <DialogDescription>
          {signed
            ? "A signed report can't be changed. Your text will be copied to the clipboard before the signed report loads."
            : "Choose which version to keep. Your text is copied to the clipboard before the other version loads. Autosave is paused until you choose."}
        </DialogDescription>
        {copyFailed && (
          <p role="alert" className="text-sm text-danger">
            Your text could not be copied to the clipboard. Copy it yourself before continuing.
          </p>
        )}
        <DialogActions>
          <Button variant="ghost" disabled={busy} onClick={() => onOpenChange(false)}>
            Decide later
          </Button>
          <Button
            variant="secondary"
            disabled={!report}
            loading={busy}
            onClick={() => void useServer()}
          >
            {signed ? "Load the signed report" : "Use the other version"}
            {copyFailed && " anyway"}
          </Button>
          {!signed && (
            <Button disabled={busy} onClick={onKeepMine}>
              Keep mine
            </Button>
          )}
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}
