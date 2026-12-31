import { GadgetViews } from "@/views/DataPageView/gadgets/GadgetViews/GadgetViews";
import { getBlockHeights } from "@/views/DataPageView/layout/BlockSizes/getBlockHeights";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

/**
 * The height that a gadget grows to beside other blocks, or undefined when it
 * stays as it is. What counts is what people see, so a height nobody has
 * changed counts too.
 */
function _getTallerHeight(options: {
  node: ProseMirrorNode;
  neighbors: readonly ProseMirrorNode[];
}): number | undefined {
  const { node, neighbors } = options;
  const view = GadgetViews.get(node.attrs.kind);
  const height = getBlockHeights(node)?.height;
  if (height === undefined || view === undefined || view.keepsHeight) {
    return undefined;
  }
  const tallest = neighbors.reduce((taller, neighbor) => {
    return Math.max(taller, getBlockHeights(neighbor)?.height ?? 0);
  }, height);
  return tallest > height ? tallest : undefined;
}

/**
 * The block that is alone in a column, and where it starts in it. The one that
 * is being moved does not count: it is still there, but about to leave.
 */
function _findOnlyBlock(options: {
  column: ProseMirrorNode;
  added: ProseMirrorNode;
}): { block: ProseMirrorNode; offset: number } | undefined {
  const { column, added } = options;
  const found: Array<{ block: ProseMirrorNode; offset: number }> = [];
  column.forEach((block, offset) => {
    if (block.attrs.id !== added.attrs.id) {
      found.push({ block, offset });
    }
  });
  return found.length === 1 ? found[0] : undefined;
}

/**
 * Keeps gadgets that come to stand side by side level. Nothing gets shorter,
 * and only a block that is alone in its column counts.
 */
export const RowHeights = {
  /** The blocks that are alone in these columns of a row. */
  getNeighbors: (
    options: Readonly<{
      row: ProseMirrorNode;
      columnIndexes: readonly number[];

      /** The block that is put into the row, before it is there. */
      added: ProseMirrorNode;
    }>,
  ): ProseMirrorNode[] => {
    const { row, columnIndexes, added } = options;
    return columnIndexes.flatMap((index) => {
      const column = row.maybeChild(index);
      return (column && _findOnlyBlock({ column, added })?.block) ?? [];
    });
  },

  /** A block as tall as the tallest one beside it, if it can grow to that. */
  grow: (
    options: Readonly<{
      node: ProseMirrorNode;
      neighbors: readonly ProseMirrorNode[];
    }>,
  ): ProseMirrorNode => {
    const { node } = options;
    const height = _getTallerHeight(options);
    return height === undefined
      ? node
      : node.type.create({ ...node.attrs, height }, node.content, node.marks);
  },

  /**
   * Makes the gadgets of a row grow to a taller block that was put into it. A
   * height that someone chose stays.
   */
  growOthers: (
    tr: Transaction,
    options: Readonly<{ rowPosition: number; added: ProseMirrorNode }>,
  ): void => {
    const { rowPosition, added } = options;
    tr.doc.nodeAt(rowPosition)!.forEach((column, columnOffset) => {
      const only = _findOnlyBlock({ column, added });
      const height =
        only?.block.attrs.height === null
          ? _getTallerHeight({ node: only.block, neighbors: [added] })
          : undefined;
      if (only && height !== undefined) {
        const columnPosition = rowPosition + 1 + columnOffset;
        setBlockAttributes(tr, {
          position: columnPosition + 1 + only.offset,
          attributes: { height },
        });
      }
    });
  },
};
