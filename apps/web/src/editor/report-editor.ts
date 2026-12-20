import { Node, type Attributes, type JSONContent } from "@tiptap/core";
import { OrderedList } from "@tiptap/extension-list";
import { NodeSelection } from "@tiptap/pm/state";
import { ReactNodeViewRenderer } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

import type { StudyImage } from "../api/studies.ts";
import { keyImagePositions, moveFigureByBlock } from "./key-image-commands.ts";
import { keyImagePlugin } from "./key-image-interactions.ts";
import { KeyImageView } from "./KeyImageView.tsx";

export const reportTemplate: JSONContent = {
  type: "doc",
  content: ["Clinical history", "Technique", "Findings", "Impression"].flatMap((text) => [
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] },
    { type: "paragraph" },
  ]),
};

// The API accepts the starting number, but not TipTap's HTML numbering-style attribute.
const ReportOrderedList = OrderedList.extend({
  addAttributes() {
    const attributes: Attributes = this.parent?.() ?? {};

    return { start: attributes.start ?? { default: 1 } };
  },
});

const KeyImage = Node.create<{ images: readonly StudyImage[] }>({
  name: "keyImage",
  group: "block",
  atom: true,
  addOptions() {
    return { images: [] };
  },
  addAttributes() {
    return { imageId: { isRequired: true }, caption: { default: "" } };
  },
  parseHTML() {
    return [
      {
        tag: "figure[data-report-image-id]",
        getAttrs(element) {
          const imageId = element.getAttribute("data-report-image-id");
          const caption = element.querySelector("figcaption")?.textContent?.slice(0, 200) ?? "";

          return imageId ? { imageId, caption } : false;
        },
      },
    ];
  },
  renderHTML({ node }) {
    const image = this.options.images.find(({ id }) => id === node.attrs.imageId);

    return [
      "figure",
      { "data-report-image-id": node.attrs.imageId },
      image
        ? ["img", { src: image.url, alt: image.label, draggable: "false" }]
        : ["span", {}, "Image unavailable"],
      ["figcaption", {}, node.attrs.caption],
    ];
  },
  addNodeView() {
    return ReactNodeViewRenderer(KeyImageView);
  },
  addProseMirrorPlugins() {
    return [
      keyImagePlugin(this.editor, new Set(this.options.images.map(({ id }) => id.toLowerCase()))),
    ];
  },
  addKeyboardShortcuts() {
    const selectOrDelete = (direction: -1 | 1) => {
      if (!this.editor.isEditable) return false;
      const { state, view } = this.editor;
      const selection = state.selection;
      if (selection instanceof NodeSelection && selection.node.type === this.type) {
        view.dispatch(state.tr.deleteSelection().scrollIntoView());

        return true;
      }
      if (!selection.empty) {
        const spansFigure = [...keyImagePositions(state.doc).values()].some(
          (pos) => pos >= selection.from && pos < selection.to,
        );
        if (spansFigure) view.dispatch(state.tr.deleteSelection().scrollIntoView());

        return spansFigure;
      }
      const { $from } = selection;
      if (!$from.parent.isTextblock || $from.depth === 0) return false;
      const start = direction < 0;
      if (start ? $from.parentOffset !== 0 : $from.parentOffset !== $from.parent.content.size)
        return false;
      const boundary = state.doc.resolve(start ? $from.before() : $from.after());
      const adjacent = start ? boundary.nodeBefore : boundary.nodeAfter;
      if (adjacent?.type !== this.type) return false;
      const pos = start ? boundary.pos - adjacent.nodeSize : boundary.pos;
      view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, pos)).scrollIntoView());

      return true;
    };
    const move = (direction: -1 | 1) => {
      if (!this.editor.isEditable) return false;
      const { state, view } = this.editor;
      const tr =
        state.selection instanceof NodeSelection
          ? moveFigureByBlock(state, state.selection.from, direction)
          : null;
      if (!tr) return false;
      view.dispatch(tr);

      return true;
    };

    return {
      Backspace: () => selectOrDelete(-1),
      Delete: () => selectOrDelete(1),
      "Alt-ArrowUp": () => move(-1),
      "Alt-ArrowDown": () => move(1),
    };
  },
});

export function reportExtensions(images: readonly StudyImage[]) {
  return [
    StarterKit.configure({
      blockquote: false,
      code: false,
      codeBlock: false,
      heading: { levels: [2, 3] },
      horizontalRule: false,
      link: false,
      orderedList: false,
      strike: false,
      trailingNode: false,
    }),
    ReportOrderedList,
    KeyImage.configure({ images }),
  ];
}
