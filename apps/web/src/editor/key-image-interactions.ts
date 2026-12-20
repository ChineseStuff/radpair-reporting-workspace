import type { Editor } from "@tiptap/core";
import { closeHistory, isHistoryTransaction } from "@tiptap/pm/history";
import { NodeSelection, Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { toast } from "sonner";

import {
  afterSelectedBlock,
  keyImagePositions,
  moveFigure,
  removeRepeatedFigures,
} from "./key-image-commands.ts";

const dragType = "application/x-radpair-study-image";
const dropMarker = new PluginKey<DecorationSet>("keyImageDrop");

export function startImageDrag(transfer: DataTransfer, id: string, moving = false) {
  transfer.setData(dragType, `${moving ? "move" : "insert"}:${id}`);
  transfer.effectAllowed = moving ? "move" : "copy";
}

function showFigure(editor: Editor, id: string, caption: boolean) {
  requestAnimationFrame(() => {
    if (editor.isDestroyed) return;
    const pos = keyImagePositions(editor.state.doc).get(id);
    if (pos === undefined) return;
    const element = editor.view.nodeDOM(pos);
    if (!(element instanceof HTMLElement)) return;
    element.scrollIntoView({ block: "nearest" });
    if (caption) {
      element.querySelector<HTMLInputElement>("input[data-figure-caption]")?.focus();
    } else {
      editor.view.focus();
      element.animate(
        [{ outline: "2px solid var(--color-primary)" }, { outline: "2px solid transparent" }],
        {
          duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 500,
        },
      );
    }
  });
}

export function insertKeyImage(
  editor: Editor,
  imageId: string,
  target = afterSelectedBlock(editor.state.selection),
) {
  if (!editor.isEditable) return;
  const id = imageId.toLowerCase();
  const existing = keyImagePositions(editor.state.doc);
  if (existing.has(id)) {
    toast("Already in report");
    showFigure(editor, id, false);

    return;
  }
  if (existing.size >= 20) {
    toast("A report can contain up to 20 key images.");

    return;
  }
  const type = editor.schema.nodes.keyImage;
  if (!type) return;
  const tr = editor.state.tr.insert(target, type.create({ imageId: id, caption: "" }));
  editor.view.dispatch(
    closeHistory(tr).setSelection(NodeSelection.create(tr.doc, target)).scrollIntoView(),
  );
  showFigure(editor, id, true);
}

function blockBoundary(view: EditorView, y: number) {
  let boundary = view.state.doc.content.size;
  view.state.doc.forEach((_node, pos) => {
    const element = view.nodeDOM(pos);
    if (!(element instanceof HTMLElement)) return;
    const rect = element.getBoundingClientRect();
    if (y < rect.top + rect.height / 2) boundary = Math.min(boundary, pos);
  });

  return boundary;
}

export function keyImagePlugin(editor: Editor, allowed: ReadonlySet<string>) {
  let deletionNotice: string | number | undefined;
  let removed = false;
  let marker: number | null = null;
  const setMarker = (view: EditorView, next: number | null) => {
    if (next === marker) return;
    marker = next;
    view.dispatch(view.state.tr.setMeta(dropMarker, next).setMeta("addToHistory", false));
  };

  return new Plugin({
    key: dropMarker,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, previous) {
        const pos: number | null | undefined = tr.getMeta(dropMarker);
        if (pos === undefined) return previous.map(tr.mapping, tr.doc);
        if (pos === null) return DecorationSet.empty;

        return DecorationSet.create(tr.doc, [
          Decoration.widget(
            pos,
            () => {
              const line = document.createElement("div");
              line.className = "pointer-events-none h-0 border-t-2 border-primary";
              line.setAttribute("aria-hidden", "true");

              return line;
            },
            { key: "key-image-drop-line" },
          ),
        ]);
      },
    },
    props: {
      decorations(state) {
        return dropMarker.getState(state);
      },
      handleDOMEvents: {
        dragover(view, event) {
          const transfer = event.dataTransfer;
          if (!editor.isEditable || !transfer?.types.includes(dragType)) return false;
          event.preventDefault();
          transfer.dropEffect = transfer.effectAllowed === "move" ? "move" : "copy";
          setMarker(view, blockBoundary(view, event.clientY));

          return true;
        },
        dragleave(view, event) {
          if (
            !(event.relatedTarget instanceof globalThis.Node) ||
            !view.dom.contains(event.relatedTarget)
          ) {
            setMarker(view, null);
          }

          return false;
        },
        drop(view, event) {
          const data = event.dataTransfer?.getData(dragType);
          if (!data) return false;
          event.preventDefault();
          const target = blockBoundary(view, event.clientY);
          setMarker(view, null);
          const [action, id] = data.split(":");
          if (!editor.isEditable || !id || !allowed.has(id)) return true;
          if (action === "insert") insertKeyImage(editor, id, target);
          else if (action === "move") {
            const from = keyImagePositions(view.state.doc).get(id);
            const tr = from === undefined ? null : moveFigure(view.state, from, target);
            if (tr) view.dispatch(closeHistory(tr));
            view.focus();
          }

          return true;
        },
        dragend(view) {
          setMarker(view, null);

          return false;
        },
      },
      handlePaste(view, _event, slice) {
        const clean = removeRepeatedFigures(slice, view.state.doc, allowed);
        if (!clean.changed) return false;
        if (clean.duplicate) toast("Already in report");
        if (clean.slice.content.size) {
          view.dispatch(
            view.state.tr.replaceSelection(clean.slice).setMeta("paste", true).scrollIntoView(),
          );
        }

        return true;
      },
    },
    filterTransaction(tr, state) {
      if (!tr.docChanged) return true;
      const next = keyImagePositions(tr.doc);
      let total = 0;
      tr.doc.descendants((node) => {
        if (node.type.name === "keyImage") total++;
      });
      if (next.size !== total || total > 20 || [...next.keys()].some((id) => !allowed.has(id))) {
        return false;
      }
      if (
        [...keyImagePositions(state.doc).keys()].some((id) => !next.has(id)) &&
        !isHistoryTransaction(tr)
      ) {
        removed = true;
        closeHistory(tr);
      }

      return true;
    },
    view() {
      return {
        update(view, previous) {
          if (previous.doc.eq(view.state.doc)) return;
          if (deletionNotice !== undefined) toast.dismiss(deletionNotice);
          if (!removed) return;
          removed = false;
          const docAfterRemoval = view.state.doc;
          deletionNotice = toast("Key image removed", {
            action: {
              label: "Undo",
              onClick: () => {
                if (!editor.isDestroyed && editor.state.doc.eq(docAfterRemoval))
                  editor.chain().focus().undo().run();
              },
            },
          });
        },
        destroy() {
          if (deletionNotice !== undefined) toast.dismiss(deletionNotice);
        },
      };
    },
  });
}
