import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Underline,
  Undo2,
} from "lucide-react";
import { useMemo, type ReactNode } from "react";

import { reportDocumentSchema } from "@radpair/shared";

import type { StudyDetail } from "../api/studies.ts";
import { formatDateTime } from "../lib/format.ts";
import { Button } from "../ui/Button.tsx";
import { reportExtensions, reportTemplate } from "./report-editor.ts";

function ReportToolbar({ editor }: { editor: Editor }) {
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      h2: editor.isActive("heading", { level: 2 }),
      h3: editor.isActive("heading", { level: 3 }),
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
      bullet: editor.isActive("bulletList"),
      ordered: editor.isActive("orderedList"),
      undo: editor.can().undo(),
      redo: editor.can().redo(),
    }),
  });
  const controls = [
    {
      label: "Heading 2",
      Icon: Heading2,
      pressed: active.h2,
      run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      label: "Heading 3",
      Icon: Heading3,
      pressed: active.h3,
      run: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      label: "Bold",
      Icon: Bold,
      pressed: active.bold,
      run: () => editor.chain().focus().toggleBold().run(),
    },
    {
      label: "Italic",
      Icon: Italic,
      pressed: active.italic,
      run: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: "Underline",
      Icon: Underline,
      pressed: active.underline,
      run: () => editor.chain().focus().toggleUnderline().run(),
    },
    {
      label: "Bullet list",
      Icon: List,
      pressed: active.bullet,
      run: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: "Numbered list",
      Icon: ListOrdered,
      pressed: active.ordered,
      run: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: "Undo",
      Icon: Undo2,
      disabled: !active.undo,
      run: () => editor.chain().focus().undo().run(),
    },
    {
      label: "Redo",
      Icon: Redo2,
      disabled: !active.redo,
      run: () => editor.chain().focus().redo().run(),
    },
  ];

  return (
    <div role="group" aria-label="Report formatting" className="flex flex-wrap gap-1">
      {controls.map(({ label, Icon, pressed, disabled, run }) => (
        <Button
          key={label}
          variant={pressed ? "secondary" : "ghost"}
          size="sm"
          aria-label={label}
          title={label}
          aria-pressed={pressed}
          disabled={disabled}
          onClick={run}
        >
          <Icon aria-hidden className="size-4" />
        </Button>
      ))}
    </div>
  );
}

export function useStudyReport(study: StudyDetail) {
  const saved = study.report ? reportDocumentSchema.safeParse(study.report.content) : null;
  const signed = study.report?.status === "signed";
  const invalid = saved?.success === false;
  const extensions = useMemo(() => reportExtensions(study.images), [study.images]);
  const editor = useEditor({
    extensions,
    content: saved?.success ? saved.data : reportTemplate,
    editable: !signed && !invalid,
    editorProps: {
      attributes: {
        "aria-label": "Report content",
        class:
          "report-content rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset",
      },
      handleDrop: (_view, event) => (event.dataTransfer?.files.length ?? 0) > 0,
      handlePaste: (_view, event) => (event.clipboardData?.files.length ?? 0) > 0,
    },
  });

  return { editor, signed, invalid };
}

type ReportEditorProps = ReturnType<typeof useStudyReport> & {
  study: StudyDetail;
  children?: ReactNode;
};

export function ReportEditor({ study, editor, signed, invalid, children }: ReportEditorProps) {
  return (
    <section
      aria-label="Report"
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-md border border-border bg-surface p-4"
    >
      <h2 className="text-lg font-semibold">Report</h2>
      {children}
      {signed ? (
        <p className="rounded-sm bg-success-subtle p-2 text-sm text-success">
          Signed by {study.report?.signedBy ?? "the radiologist"}
          {study.report?.signedAt && ` on ${formatDateTime(study.report.signedAt)}`}. This report is
          final and read-only.
        </p>
      ) : null}
      {invalid ? (
        <p role="alert" className="text-sm text-danger">
          This report could not be loaded.
        </p>
      ) : (
        editor && (
          <>
            {!signed && <ReportToolbar editor={editor} />}
            <div className="min-h-40 flex-1 overflow-y-auto border-t border-border">
              <EditorContent editor={editor} />
            </div>
          </>
        )
      )}
    </section>
  );
}
