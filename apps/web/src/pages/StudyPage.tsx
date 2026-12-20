import { useEditorState } from "@tiptap/react";
import { useState } from "react";
import { Link, useLocation, useParams } from "react-router";

import { useStudy, type StudyDetail } from "../api/studies.ts";
import { keyImagePositions } from "../editor/key-image-commands.ts";
import { insertKeyImage } from "../editor/key-image-interactions.ts";
import { ReportEditor, useStudyReport } from "../editor/ReportEditor.tsx";
import { formatDateTime } from "../lib/format.ts";
import { ErrorState } from "../ui/ErrorState.tsx";
import { Skeleton } from "../ui/Skeleton.tsx";
import { StatusBadge } from "../ui/StatusBadge.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/Tabs.tsx";
import { Toaster } from "../ui/Toaster.tsx";
import { ImageThumbnails } from "./study/ImageThumbnails.tsx";
import { ImageViewer } from "./study/ImageViewer.tsx";

function StudyWorkspace({ study }: { study: StudyDetail }) {
  const [tab, setTab] = useState("images");
  const report = useStudyReport(study);
  const { editor } = report;
  const placed =
    useEditorState({
      editor,
      selector: ({ editor }) => (editor ? [...keyImagePositions(editor.state.doc).keys()] : []),
    }) ?? [];

  function insert(id: string) {
    if (!editor) return;
    setTab("report");
    insertKeyImage(editor, id);
  }
  const onInsert = editor?.isEditable ? insert : undefined;

  return (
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
      </TabsContent>
    </Tabs>
  );
}

const panelClass =
  "flex min-h-0 min-w-0 flex-1 flex-col data-[state=inactive]:hidden lg:data-[state=inactive]:flex";

export function StudyPage() {
  const { id = "" } = useParams();
  const { state } = useLocation();
  const search =
    typeof state?.worklistSearch === "string" && state.worklistSearch.startsWith("?")
      ? state.worklistSearch
      : "";
  const { data: study, isPending, error, refetch, isRefetching } = useStudy(id);

  return (
    <div className="flex h-dvh flex-col">
      <header className="shrink-0 border-b border-border bg-surface-muted">
        <div className="mx-auto grid max-w-7xl gap-2 px-3 py-3 sm:px-6">
          <Link
            className="w-fit rounded-sm text-sm text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
            to={{ pathname: "/", search }}
          >
            Back to worklist
          </Link>
          {study && (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="text-xl font-semibold">{study.patientName}</h1>
                <StatusBadge status={study.report?.status ?? "unread"} />
              </div>
              <p className="text-sm text-text-muted tabular-nums">
                {study.patientMrn} · {study.accession} · {formatDateTime(study.studyDate)}
              </p>
              <p className="text-sm">{study.description}</p>
            </>
          )}
        </div>
      </header>
      <main className="mx-auto flex min-h-0 w-full max-w-7xl flex-1 flex-col p-3 sm:p-6">
        {isPending && <Skeleton role="status" aria-label="Loading study" className="h-52" />}
        {error && !study && (
          <ErrorState
            title="Could not load the study"
            message={error.message}
            onRetry={() => void refetch()}
            retrying={isRefetching}
          />
        )}
        {study && <StudyWorkspace key={study.id} study={study} />}
      </main>
      <Toaster />
    </div>
  );
}
