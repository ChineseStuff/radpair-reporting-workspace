import { z } from "zod";

const mark = z.strictObject({ type: z.enum(["bold", "italic", "underline"]) });
const inline = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("text"),
    text: z.string().min(1),
    marks: z.array(mark).optional(),
  }),
  z.strictObject({ type: z.literal("hardBreak") }),
]);
const paragraph = z.strictObject({
  type: z.literal("paragraph"),
  content: z.array(inline).optional(),
});
const heading = z.strictObject({
  type: z.literal("heading"),
  attrs: z.strictObject({ level: z.union([z.literal(2), z.literal(3)]) }),
  content: z.array(inline).optional(),
});
const keyImage = z.strictObject({
  type: z.literal("keyImage"),
  attrs: z.strictObject({ imageId: z.uuid(), caption: z.string().trim().max(200) }),
});

type ListItem = { type: "listItem"; content: Block[] };
type List = { type: "bulletList" | "orderedList"; attrs?: { start?: number }; content: ListItem[] };
type Block = z.infer<typeof paragraph | typeof heading | typeof keyImage> | List;

const listItem = z.strictObject({
  type: z.literal("listItem"),
  content: z.tuple(
    [paragraph],
    z.lazy(() => block),
  ),
});
const block: z.ZodType<Block> = z.discriminatedUnion("type", [
  paragraph,
  heading,
  keyImage,
  z.strictObject({ type: z.literal("bulletList"), content: z.array(listItem).min(1) }),
  z.strictObject({
    type: z.literal("orderedList"),
    attrs: z.strictObject({ start: z.int().min(1).optional() }).optional(),
    content: z.array(listItem).min(1),
  }),
]);
export const reportDocumentSchema = z.strictObject({
  type: z.literal("doc"),
  content: z.array(block).min(1),
});

export function exceedsJsonDepth(value: unknown, limit = 20): boolean {
  if (value === null || typeof value !== "object") return false;

  return limit === 0 || Object.values(value).some((child) => exceedsJsonDepth(child, limit - 1));
}

export function inspectReportDocument(doc: z.infer<typeof reportDocumentSchema>) {
  let textLength = 0;
  let hasText = false;
  const images: { imageId: string; caption: string; path: (number | string)[] }[] = [];
  function visit(nodes: Block[], path: (number | string)[]) {
    nodes.forEach((node, index) => {
      const nodePath = [...path, index];
      if (node.type === "keyImage") images.push({ ...node.attrs, path: [...nodePath, "attrs"] });
      else if (node.type === "paragraph" || node.type === "heading") {
        for (const child of node.content ?? []) {
          if (child.type !== "text") continue;
          textLength += child.text.length;
          // Headings are the template's section titles; only written content makes a report signable.
          if (node.type === "paragraph") hasText ||= child.text.trim().length > 0;
        }
      } else {
        node.content.forEach((item, i) =>
          visit(item.content, [...nodePath, "content", i, "content"]),
        );
      }
    });
  }
  visit(doc.content, ["content"]);

  return { textLength, hasText, images };
}
