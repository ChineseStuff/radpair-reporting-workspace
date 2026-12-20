import { useEditorState, type Editor } from "@tiptap/react";
import { PenLine } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  inspectReportDocument,
  reportDocumentSchema,
  SIGNER_NAME,
  type LateralityIssue,
} from "@radpair/shared";

import { signReport } from "../../api/reports.ts";
import { Button } from "../../ui/Button.tsx";
import {
  Dialog,
  DialogActions,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "../../ui/Dialog.tsx";
import { Tooltip } from "../../ui/Tooltip.tsx";
import type { Autosave, ServerReport } from "../autosave/autosave.ts";
import { LateralityWarnings } from "../laterality/LateralityPanel.tsx";
import { currentLateralityIssues } from "../laterality/useLateralityIssues.ts";
import { signFailureAction } from "./sign-failure.ts";

type Props = {
  studyId: string;
  editor: Editor;
  autosave: Autosave;
  /** The study's side and body part, for the laterality warnings in the confirmation. */
  laterality: { laterality: string; bodyPart: string };
  onSigned: (report: ServerReport) => void;
  onCaptionRequired: (imageId: string) => void;
};

const EMPTY_MESSAGE = "Write the report before signing.";

/** Spec §7: save pending changes, confirm, then sign; a signed report is final. */
export function SignReport({
  studyId,
  editor,
  autosave,
  laterality,
  onSigned,
  onCaptionRequired,
}: Props) {
  // The same shared rule the server applies before signing.
  const hasText = useEditorState({
    editor,
    selector: ({ editor }) => {
      const doc = reportDocumentSchema.safeParse(editor.getJSON());

      return doc.success && inspectReportDocument(doc.data).hasText;
    },
  });
  const [open, setOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<LateralityIssue[]>([]);

  async function start() {
    if (!hasText) {
      toast(EMPTY_MESSAGE);

      return;
    }
    setPreparing(true);
    const saved = await autosave.flush();
    setPreparing(false);
    if (!saved) {
      toast("Your latest changes aren't saved yet. Check the save status, then sign.");

      return;
    }
    setError(null);
    // Checked now, not taken from the delayed panel, so the dialog matches what is signed.
    setWarnings(currentLateralityIssues(editor, laterality));
    setOpen(true);
  }

  async function sign() {
    setSigning(true);
    setError(null);
    try {
      onSigned(await signReport(studyId, autosave.getState().version));
      setOpen(false);
      toast("Report signed");
    } catch (failure) {
      const action = signFailureAction(failure);
      if (action.type === "caption-required") {
        setOpen(false);
        toast("Add a caption to every key image before signing.");
        onCaptionRequired(action.imageId);
      } else if (action.type === "signed-elsewhere") {
        // The conflict dialog copies this tab's text and asks before loading the signed report.
        setOpen(false);
        autosave.reportConflict("REPORT_SIGNED", action.report);
      } else {
        setError(action.text);
      }
    } finally {
      setSigning(false);
    }
  }

  return (
    <>
      <Tooltip content={EMPTY_MESSAGE} disabled={hasText}>
        <Button size="sm" aria-disabled={!hasText} loading={preparing} onClick={() => void start()}>
          <PenLine aria-hidden className="size-4" />
          Sign report
        </Button>
      </Tooltip>
      <Dialog open={open} onOpenChange={(next) => !signing && setOpen(next)}>
        <DialogContent layout="card">
          <DialogTitle>Sign report</DialogTitle>
          <DialogDescription>
            Sign as {SIGNER_NAME}? A signed report can't be changed.
          </DialogDescription>
          <LateralityWarnings issues={warnings} />
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <DialogActions>
            <Button variant="secondary" disabled={signing} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={signing} onClick={() => void sign()}>
              Sign report
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </>
  );
}
