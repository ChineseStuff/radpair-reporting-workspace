import { Fragment, Slice, type Node } from "@tiptap/pm/model";
import { NodeSelection, type EditorState, type Selection } from "@tiptap/pm/state";

const figure = (node: Node | null) => node?.type.name === "keyImage";

export function keyImagePositions(doc: Node) {
  const positions = new Map<string, number>();
  doc.descendants((node, pos) => {
    if (figure(node)) positions.set(String(node.attrs.imageId).toLowerCase(), pos);
  });

  return positions;
}

export function afterSelectedBlock(selection: Selection) {
  const { $to } = selection;

  return $to.depth ? $to.after(1) : $to.pos;
}

export function moveFigure(state: EditorState, from: number, to: number) {
  const node = state.doc.nodeAt(from);
  if (!node || !figure(node) || (to >= from && to <= from + node.nodeSize)) return null;
  const tr = state.tr.delete(from, from + node.nodeSize);
  const target = tr.mapping.map(to);
  tr.insert(target, node);

  return tr.setSelection(NodeSelection.create(tr.doc, target)).scrollIntoView();
}

export function moveFigureByBlock(state: EditorState, from: number, direction: -1 | 1) {
  const $from = state.doc.resolve(from);
  const current = $from.nodeAfter;
  if (!current || !figure(current)) return null;
  const index = $from.index();
  const neighbor = $from.parent.maybeChild(index + direction);
  if (neighbor) {
    const up = direction < 0;
    const first = up ? index - 1 : index;
    const replacement = Fragment.fromArray(up ? [current, neighbor] : [neighbor, current]);
    if ($from.parent.canReplace(first, first + 2, replacement)) {
      const start = up ? from - neighbor.nodeSize : from;
      const tr = state.tr.replaceWith(start, start + replacement.size, replacement);
      const moved = up ? start : start + neighbor.nodeSize;

      return tr.setSelection(NodeSelection.create(tr.doc, moved)).scrollIntoView();
    }
  }
  // A list item requires a leading paragraph. If the figure can't move within its
  // container, move it outside the enclosing block rather than invalidating the list.
  if ($from.depth > 0)
    return moveFigure(state, from, direction < 0 ? $from.before(1) : $from.after(1));

  return null;
}

export function removeRepeatedFigures(slice: Slice, doc: Node, allowed: ReadonlySet<string>) {
  const seen = new Set(keyImagePositions(doc).keys());
  let duplicate = false;
  let changed = false;
  function clean(fragment: Fragment): Fragment {
    const kept: Node[] = [];
    fragment.forEach((node) => {
      if (figure(node)) {
        const id = String(node.attrs.imageId).toLowerCase();
        if (seen.has(id) || !allowed.has(id)) {
          duplicate ||= seen.has(id);
          changed = true;

          return;
        }
        seen.add(id);
      }
      kept.push(node.isLeaf ? node : node.copy(clean(node.content)));
    });

    return Fragment.fromArray(kept);
  }
  const content = clean(slice.content);
  const open = Slice.maxOpen(content);

  return {
    changed,
    duplicate,
    slice: changed
      ? new Slice(
          content,
          Math.min(open.openStart, slice.openStart),
          Math.min(open.openEnd, slice.openEnd),
        )
      : slice,
  };
}
