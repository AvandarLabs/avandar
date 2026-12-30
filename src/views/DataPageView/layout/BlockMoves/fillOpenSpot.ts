import { RowHeights } from "@/views/DataPageView/layout/RowHeights";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

/**
 * Puts a block in place of the blank line that is all a column or box holds,
 * and returns where it landed. In a column, the row stays level: the block
 * grows to a taller one beside it, or the others grow to it. A caller can
 * preserve an explicit height on the added block.
 */
export function fillOpenSpot(
  tr: Transaction,
  options: Readonly<{
    /** Anywhere directly in the column or box. */
    position: number;
    node: ProseMirrorNode;
    preserveHeight?: boolean;
  }>,
): number {
  const { position, node, preserveHeight = false } = options;
  const $spot = tr.doc.resolve(position);
  const start = $spot.start();
  if ($spot.parent.type.name !== "column") {
    tr.replaceWith(start, $spot.end(), node);
    return start;
  }
  const columnIndex = $spot.index(-1);
  const neighbors = RowHeights.getNeighbors({
    row: $spot.node(-1),
    columnIndexes: [columnIndex - 1, columnIndex + 1],
    added: node,
  });
  const added =
    preserveHeight && node.attrs.height != null
      ? node
      : RowHeights.grow({ node, neighbors });
  tr.replaceWith(start, $spot.end(), added);
  RowHeights.growOthers(tr, { rowPosition: $spot.before(-1), added });
  return start;
}
