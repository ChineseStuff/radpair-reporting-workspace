import { NodeSelection, Selection } from "@tiptap/pm/state";
import { NodeViewWrapper, useEditorState, type NodeViewProps } from "@tiptap/react";
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from "lucide-react";
import { useId } from "react";

import type { StudyImage } from "../api/studies.ts";
import { cn } from "../lib/utils.ts";
import { Button } from "../ui/Button.tsx";
import { Input } from "../ui/Input.tsx";
import { moveFigureByBlock } from "./key-image-commands.ts";
import { startImageDrag } from "./key-image-interactions.ts";

export function KeyImageView({
  node,
  editor,
  extension,
  updateAttributes,
  deleteNode,
  getPos,
  selected,
}: NodeViewProps) {
  const images: readonly StudyImage[] = extension.options.images;
  const image = images.find(
    ({ id }) => id.toLowerCase() === String(node.attrs.imageId).toLowerCase(),
  );
  const caption: string = node.attrs.caption;
  const counter = useId();
  const label = image?.label ?? "Image unavailable";
  const pos = getPos();
  const isEditable = useEditorState({ editor, selector: ({ editor }) => editor.isEditable });
  const editable = isEditable && pos !== undefined;

  function move(direction: -1 | 1) {
    const from = getPos();
    if (from === undefined) return;
    const tr = moveFigureByBlock(editor.state, from, direction);
    if (tr) editor.view.dispatch(tr);
    editor.view.focus();
  }

  function focusText() {
    const from = getPos();
    if (from === undefined) return;
    const { state, view } = editor;
    const after = state.doc.resolve(from + node.nodeSize);
    const selection =
      Selection.findFrom(after, 1, true) ?? Selection.findFrom(state.doc.resolve(from), -1, true);
    if (selection) view.dispatch(state.tr.setSelection(selection).scrollIntoView());
    view.focus();
  }

  return (
    <NodeViewWrapper
      as="figure"
      data-key-image=""
      className={cn(
        "grid grid-cols-1 gap-2 rounded-md border border-border bg-surface p-2",
        selected && "ring-2 ring-primary",
      )}
    >
      {image && (
        <img
          className="max-w-full rounded-sm"
          src={image.url}
          alt={image.label}
          draggable={false}
        />
      )}
      <figcaption className="grid gap-2">
        <span className="text-sm font-semibold">{label}</span>
        {editable ? (
          <div className="grid gap-1">
            <Input
              value={caption}
              data-figure-caption=""
              aria-label={`Caption: ${label}`}
              aria-describedby={caption.length >= 180 ? counter : undefined}
              placeholder="Add a caption"
              maxLength={200}
              onChange={(event) => updateAttributes({ caption: event.target.value })}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== "Escape") return;
                event.preventDefault();
                event.stopPropagation();
                focusText();
              }}
            />
            {caption.length >= 180 && (
              <span id={counter} className="text-xs text-text-muted">
                {caption.length} / 200
              </span>
            )}
          </div>
        ) : (
          caption && <span>{caption}</span>
        )}
      </figcaption>
      {editable && (
        <div
          role="group"
          aria-label={`Key image controls: ${label}`}
          className="flex flex-wrap gap-1"
        >
          <Button
            draggable
            variant="ghost"
            size="sm"
            aria-label="Drag key image"
            title="Drag key image"
            className="cursor-grab"
            onDragStart={(event) => {
              event.stopPropagation();
              const from = getPos();
              if (from === undefined) return;
              const { state, view } = editor;
              view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, from)));
              startImageDrag(event.dataTransfer, String(node.attrs.imageId).toLowerCase(), true);
            }}
          >
            <GripVertical aria-hidden className="pointer-events-none size-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Move image up"
            title="Move image up"
            onClick={() => move(-1)}
          >
            <ArrowUp aria-hidden className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Move image down"
            title="Move image down"
            onClick={() => move(1)}
          >
            <ArrowDown aria-hidden className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label="Remove key image"
            title="Remove key image"
            onClick={() => {
              deleteNode();
              editor.view.focus();
            }}
          >
            <Trash2 aria-hidden className="size-4" />
          </Button>
        </div>
      )}
    </NodeViewWrapper>
  );
}
