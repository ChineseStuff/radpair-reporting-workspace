import { useQueryClient } from "@tanstack/react-query";
import type { JSONContent } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useBlocker, useLocation, useParams } from "react-router";
import { toast } from "sonner";

import type { ReportStatus } from "@radpair/shared";

import { useStudy, type StudyDetail } from "../api/studies.ts";
import { keyImagePositions } from "../editor/key-image-commands.ts";
import { insertKeyImage } from "../editor/key-image-interactions.ts";
import { ReportEditor, useStudyReport } from "../editor/ReportEditor.tsx";
import type { Autosave, AutosaveState, ServerReport } from "../features/autosave/autosave.ts";
import { ConflictDialog } from "../features/autosave/ConflictDialog.tsx";
import { SaveIndicator } from "../features/autosave/SaveIndicator.tsx";
import { useAutosave } from "../features/autosave/useAutosave.ts";
import { LateralityPanel } from "../features/laterality/LateralityPanel.tsx";
import { useLateralityIssues } from "../features/laterality/useLateralityIssues.ts";
import { SignReport } from "../features/signing/SignReport.tsx";
import { formatDateTime } from "../lib/format.ts";
import { Button } from "../ui/Button.tsx";
import {
  Dialog,
  DialogActions,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "../ui/Dialog.tsx";
import { ErrorState } from "../ui/ErrorState.tsx";
import { Skeleton } from "../ui/Skeleton.tsx";
import { StatusBadge } from "../ui/StatusBadge.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/Tabs.tsx";
import { Toaster } from "../ui/Toaster.tsx";
import { ImageThumbnails } from "./study/ImageThumbnails.tsx";
import { ImageViewer } from "./study/ImageViewer.tsx";

type HeaderProps = {
  search: string;
  study?: StudyDetail;
  status?: ReportStatus;
  actions?: ReactNode;
};

function StudyHeader({ search, study, status, actions }: HeaderProps) {
  return (
    <header className="shrink-0 border-b border-border bg-surface-muted">
      <div className="mx-auto grid max-w-7xl gap-2 px-3 py-3 sm:px-6">
        <Link
          className="w-fit rounded-sm text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
          to={{ pathname: "/", search }}
        >
          Back to worklist
        </Link>
        {study && (
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
            <div className="grid gap-2">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-xl font-semibold">{study.patientName}</h1>
                {status && <StatusBadge status={status} />}
              </div>
              <p className="text-sm text-text-muted tabular-nums">
                {study.patientMrn} · {study.accession} · {formatDateTime(study.studyDate)}
              </p>
              <p className="text-sm">{study.description}</p>
            </div>
            {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
          </div>
        )}
      </div>
    </header>
  );
}

/**
 * leaving the study first saves pending changes. If that save fails, the
 * navigation is held and the user decides.
 */
function useSaveBeforeLeaving(autosave: Autosave) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      currentLocation.pathname !== nextLocation.pathname && autosave.hasUnsavedChanges(),
  );
  const [failed, setFailed] = useState(false);
  const blocked = blocker.state === "blocked";

  useEffect(() => {
    if (!blocked) return;
    let cancelled = false;
    void autosave.flush().then((saved) => {
      if (cancelled) return;
      if (saved) blocker.proceed?.();
      else setFailed(true);
    });

    return () => {
      cancelled = true;
    };
    // `blocker` is a new object on every render; only the blocked state matters here.
  }, [blocked, autosave]); // oxlint-disable-line react-hooks/exhaustive-deps

  return {
    failed: blocked && failed,
    stay: () => {
      setFailed(false);
      blocker.reset?.();
    },
    leave: () => {
      setFailed(false);
      blocker.proceed?.();
    },
  };
}

function LeaveDialog({
  state,
  guard,
}: {
  state: AutosaveState;
  guard: ReturnType<typeof useSaveBeforeLeaving>;
}) {
  return (
    <Dialog open={guard.failed} onOpenChange={(open) => !open && guard.stay()}>
      <DialogContent layout="card">
        <DialogTitle>Your latest changes aren't saved</DialogTitle>
        <DialogDescription>
          {state.status === "conflict"
            ? "This report was changed in another tab or window. Resolve the conflict to save your changes."
            : "Stay to retry, or leave and lose them."}
        </DialogDescription>
        {state.status !== "conflict" && state.error && (
          <p className="text-sm text-danger">{state.error}</p>
        )}
        <DialogActions>
          <Button variant="danger" onClick={guard.leave}>
            Leave without saving
          </Button>
          <Button onClick={guard.stay}>Stay on this page</Button>
        </DialogActions>
      </DialogContent>
    </Dialog>
  );
}

function StudyWorkspace({ study, search }: { study: StudyDetail; search: string }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("images");
  const report = useStudyReport(study);
  const { editor } = report;
  const { autosave, state } = useAutosave(study, editor);
  const guard = useSaveBeforeLeaving(autosave);
  const [conflictOpen, setConflictOpen] = useState(false);
  const placed =
    useEditorState({
      editor,
      selector: ({ editor }) => (editor ? [...keyImagePositions(editor.state.doc).keys()] : []),
    }) ?? [];
  const editable = useEditorState({
    editor,
    selector: ({ editor }) => editor?.isEditable ?? false,
  });
  const lateralityIssues = useLateralityIssues(editor, study);

  // A new conflict opens the dialog; "Decide later" closes it, the indicator reopens it.
  useEffect(() => {
    if (state.conflict) setConflictOpen(true);
  }, [state.conflict]);

  const status: ReportStatus =
    state.status === "signed" ? "signed" : state.version > 0 ? "draft" : "unread";

  /** Shows the server's copy: the other tab's version, or a signed report. */
  function loadServerReport(next: ServerReport) {
    if (!editor) return;
    autosave.acceptServer(next);
    editor.commands.setContent(next.content as JSONContent, { emitUpdate: false });
    if (next.status === "signed") editor.setEditable(false);
    queryClient.setQueryData<StudyDetail>(["studies", study.id], (old) =>
      old ? { ...old, report: next } : old,
    );
    void queryClient.invalidateQueries({ queryKey: ["studies"], exact: true });
    setConflictOpen(false);
  }

  function focusCaption(imageId: string) {
    if (!editor) return;
    setTab("report");
    const pos = keyImagePositions(editor.state.doc).get(imageId.toLowerCase());
    const element = pos === undefined ? null : editor.view.nodeDOM(pos);
    if (!(element instanceof HTMLElement)) return;
    element.scrollIntoView({ block: "nearest" });
    element.querySelector<HTMLInputElement>("input[data-figure-caption]")?.focus();
  }

  function insert(id: string) {
    if (!editor) return;
    setTab("report");
    insertKeyImage(editor, id);
  }
  const onInsert = editable ? insert : undefined;

  return (
    <>
      <StudyHeader
        search={search}
        study={study}
        status={status}
        actions={
          editor && (
            <>
              <SaveIndicator
                state={state}
                onRetry={autosave.retry}
                onResolveConflict={() => setConflictOpen(true)}
              />
              {editable && (
                <SignReport
                  studyId={study.id}
                  editor={editor}
                  autosave={autosave}
                  laterality={study}
                  onSigned={loadServerReport}
                  onCaptionRequired={focusCaption}
                />
              )}
            </>
          )
        }
      />
      <main className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col p-3 sm:p-6">
        <Tabs
          value={tab}
          onValueChange={setTab}
          className="min-h-0 flex-1 lg:grid lg:grid-cols-2 lg:grid-rows-1"
        >
          <TabsList aria-label="Study workspace" className="lg:hidden">
            <TabsTrigger value="images">Images</TabsTrigger>
            <TabsTrigger value="report">Report</TabsTrigger>
          </TabsList>
          <TabsContent value="images" forceMount className={panelClass}>
            <ImageViewer images={study.images} placed={placed} onInsert={onInsert} />
          </TabsContent>
          <TabsContent value="report" forceMount className={panelClass}>
            <ReportEditor study={study} {...report}>
              {onInsert && study.images.length > 0 && (
                <details className="rounded-sm border border-border p-2 lg:hidden">
                  <summary className="cursor-pointer text-sm font-medium">Study image tray</summary>
                  <ImageThumbnails images={study.images} placed={placed} onInsert={onInsert} />
                </details>
              )}
            </ReportEditor>
            {editor && editable && (
              <LateralityPanel editor={editor} study={study} issues={lateralityIssues} />
            )}
          </TabsContent>
        </Tabs>
      </main>
      {editor && state.conflict && (
        <ConflictDialog
          editor={editor}
          conflict={state.conflict}
          open={conflictOpen}
          onOpenChange={setConflictOpen}
          onKeepMine={() => {
            autosave.keepMine();
            setConflictOpen(false);
          }}
          onUseServer={(next, copied) => {
            loadServerReport(next);
            toast(
              copied
                ? "Your text was copied to the clipboard."
                : "Your text could not be copied to the clipboard.",
            );
          }}
        />
      )}
      <LeaveDialog state={state} guard={guard} />
    </>
  );
}

const panelClass =
  "flex min-h-0 min-w-0 flex-1 flex-col gap-3 data-[state=inactive]:hidden lg:data-[state=inactive]:flex";

export function StudyPage() {
  const { id = "" } = useParams();
  const { state } = useLocation();
  const search =
    typeof state?.worklistSearch === "string" && state.worklistSearch.startsWith("?")
      ? state.worklistSearch
      : "";
  const { data: study, isPending, error, refetch, isRefetching } = useStudy(id);

  return (
    // The page never scrolls: the header stays put and each pane manages its own height.
    <div className="flex h-dvh flex-col">
      {study ? (
        <StudyWorkspace key={study.id} study={study} search={search} />
      ) : (
        <>
          <StudyHeader search={search} />
          <main className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col p-3 sm:p-6">
            {isPending && <Skeleton role="status" aria-label="Loading study" className="h-52" />}
            {error && (
              <ErrorState
                title="Could not load the study"
                message={error.message}
                onRetry={() => void refetch()}
                retrying={isRefetching}
              />
            )}
          </main>
        </>
      )}
      <Toaster />
    </div>
  );
}
