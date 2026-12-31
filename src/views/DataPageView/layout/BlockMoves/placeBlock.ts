import { Fragment } from "@tiptap/pm/model";
import { match } from "ts-pattern";
import { fillOpenSpot } from "@/views/DataPageView/layout/BlockMoves/fillOpenSpot";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import { PageRows } from "@/views/DataPageView/layout/PageRows/PageRows";
import { RowHeights } from "@/views/DataPageView/layout/RowHeights";
import type { BlockDropTarget } from "@/views/DataPageView/layout/PageGeometry.types";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

/**
 * A block as it joins the line of its new neighbors: as tall as the tallest
 * one if it can grow to that, and without the space it had above it.
 */
function _matchLine(options: {
  node: ProseMirrorNode;
  neighbors: readonly ProseMirrorNode[];
}): ProseMirrorNode {
  const grown = RowHeights.grow(options);
  const { attrs, content, marks, type } = grown;
  return "spaceAbove" in attrs
    ? type.create({ ...attrs, spaceAbove: null }, content, marks)
    : grown;
}

/** Puts a block at a drop target and returns where it landed. */
export function placeBlock(
  tr: Transaction,
  options: Readonly<{ target: BlockDropTarget; node: ProseMirrorNode }>,
): number {
  const { target, node } = options;
  return match(target)
    .with({ type: "insert" }, ({ position }) => {
      const $target = tr.doc.resolve(position);
      // A blank line that is all a column or box holds makes way.
      if (PageRows.isOpenSpot($target.parent)) {
        return fillOpenSpot(tr, { position, node });
      }
      tr.insert(position, node);
      return position;
    })
    .with({ type: "besideBlock" }, (besideTarget) => {
      const neighbors = [tr.doc.nodeAt(besideTarget.position)!];
      const added = _matchLine({ node, neighbors });
      const content = Fragment.from(added);
      const landed = PageRows.wrapBeside(tr, { ...besideTarget, content });
      RowHeights.growOthers(tr, { rowPosition: besideTarget.position, added });
      return landed;
    })
    .with({ type: "canvas" }, ({ position: areaPosition, box }) => {
      return CanvasItems.add(tr, { areaPosition, node, box });
    })
    .with({ type: "besideColumn" }, (columnTarget) => {
      const { rowPosition, columnIndex } = columnTarget;
      const neighbors = RowHeights.getNeighbors({
        row: tr.doc.nodeAt(rowPosition)!,
        columnIndexes: [columnIndex - 1, columnIndex],
        added: node,
      });
      const added = _matchLine({ node, neighbors });
      const content = Fragment.from(added);
      const landed = PageRows.insertColumn(tr, { ...columnTarget, content });
      RowHeights.growOthers(tr, { rowPosition, added });
      return landed;
    })
    .exhaustive();
}
