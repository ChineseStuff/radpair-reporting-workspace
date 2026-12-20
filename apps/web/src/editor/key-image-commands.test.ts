import { getSchema } from "@tiptap/core";
import { Fragment, Slice } from "@tiptap/pm/model";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import { expect, it } from "vitest";

import { reportDocumentSchema } from "@radpair/shared";

import {
  afterSelectedBlock,
  keyImagePositions,
  moveFigure,
  moveFigureByBlock,
  removeRepeatedFigures,
} from "./key-image-commands.ts";
import { keyImagePlugin } from "./key-image-interactions.ts";
import { reportExtensions } from "./report-editor.ts";

const id = "7d0f4c1e-2b3a-4c5d-8e9f-0a1b2c3d4e5f";
const schema = getSchema(reportExtensions([]));
const paragraph = schema.node("paragraph", null, schema.text("Sample"));
const figure = schema.node("keyImage", { imageId: id, caption: "Original caption" });
const doc = schema.node("doc", null, [paragraph, figure, paragraph]);

it("inserts after the whole top-level block, not inside the line of text", () => {
  expect(afterSelectedBlock(TextSelection.create(doc, 3))).toBe(paragraph.nodeSize);
});

it("moves the same figure one block in either direction without changing its caption", () => {
  const start = paragraph.nodeSize;
  const state = EditorState.create({ doc });
  const down = moveFigure(state, start, doc.content.size);
  expect(down?.doc.lastChild?.eq(figure)).toBe(true);
  expect(down?.doc.childCount).toBe(3);
  const up = moveFigure(state, start, 0);
  expect(up?.doc.firstChild?.eq(figure)).toBe(true);
  expect(moveFigure(state, start, start + figure.nodeSize)).toBeNull();
});

it("drops repeated or foreign figures from paste while retaining the surrounding text", () => {
  const paste = new Slice(Fragment.fromArray([paragraph, figure, paragraph]), 1, 1);
  const result = removeRepeatedFigures(paste, doc, new Set([id]));
  expect(result.duplicate).toBe(true);
  expect(result.slice.content.childCount).toBe(2);
  expect(result.slice.content.firstChild?.eq(paragraph)).toBe(true);
  const foreign = removeRepeatedFigures(paste, schema.node("doc", null, [paragraph]), new Set());
  expect(foreign.slice.content.childCount).toBe(2);
});

it("moves a study figure pasted inside a list without losing its caption or list text", () => {
  const text = schema.node("paragraph", null, schema.text("abc"));
  const item = schema.node("listItem", null, [text, text]);
  const list = schema.node("bulletList", null, [item]);
  const initial = schema.node("doc", null, [list, paragraph]);
  let state: EditorState;
  const view = {
    get state() {
      return state;
    },
    dispatch(tr: Parameters<EditorState["apply"]>[0]) {
      state = state.apply(tr);
    },
  };
  const plugin = keyImagePlugin({ isEditable: true, view } as never, new Set([id]));
  state = EditorState.create({
    doc: initial,
    selection: TextSelection.create(initial, 6),
    plugins: [plugin],
  });
  const pasted = new Slice(Fragment.from(figure), 0, 0);
  if (!plugin.props.handlePaste?.call(plugin, view as never, {} as ClipboardEvent, pasted)) {
    view.dispatch(state.tr.replaceSelection(pasted));
  }

  const from = keyImagePositions(state.doc).get(id)!;
  expect(state.doc.resolve(from).parent.type.name).toBe("listItem");
  const down = moveFigureByBlock(state, from, 1)!;
  const reorderedList = schema.node("bulletList", null, [
    schema.node("listItem", null, [text, text, figure]),
  ]);
  expect(down.doc.eq(schema.node("doc", null, [reorderedList, paragraph]))).toBe(true);
  expect(reportDocumentSchema.parse(down.doc.toJSON()).type).toBe("doc");
  expect(down.doc.textContent).toBe(initial.textContent);

  const up = moveFigureByBlock(state, from, -1)!;
  expect(up.doc.eq(schema.node("doc", null, [figure, list, paragraph]))).toBe(true);
  expect(reportDocumentSchema.parse(up.doc.toJSON()).type).toBe("doc");
  for (const tr of [up, down]) expect(tr.doc.nodeAt(tr.selection.from)?.eq(figure)).toBe(true);
});
