import type { Transaction } from "@tiptap/pm/state";

/**
 * Takes the block that starts at `position` off the page. The last block of a
 * page, a column, or a box leaves a blank line in its place.
 */
export function removeDataPageBlock(tr: Transaction, position: number): void {
  const { parent } = tr.doc.resolve(position);
  const node = tr.doc.nodeAt(position);
  if (!node) {
    return;
  }
  const end = position + node.nodeSize;
  if (parent.childCount === 1) {
    tr.replaceWith(position, end, tr.doc.type.schema.nodes.paragraph!.create());
    return;
  }
  tr.delete(position, end);
}
