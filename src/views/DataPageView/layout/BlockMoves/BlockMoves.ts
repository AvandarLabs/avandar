import { NodeSelection } from "@tiptap/pm/state";
import { match } from "ts-pattern";
import { BlockFit } from "@/views/DataPageView/layout/BlockMoves/BlockFit";
import { cutBlock } from "@/views/DataPageView/layout/BlockMoves/cutBlock";
import { isAloneInColumn } from "@/views/DataPageView/layout/BlockMoves/isAloneInColumn";
import { placeBlock } from "@/views/DataPageView/layout/BlockMoves/placeBlock";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import { MAX_ROW_COLUMNS } from "@/views/DataPageView/layout/ColumnWidths/ColumnWidths";
import { PageRows } from "@/views/DataPageView/layout/PageRows/PageRows";
import type { BlockDropTarget } from "@/views/DataPageView/layout/PageGeometry.types";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

type Move = { doc: ProseMirrorNode; from: number; target: BlockDropTarget };

/** Where a block has its column to itself in the row it is dropped on. */
function _getOwnColumnIndex(move: Move): number | undefined {
  const { doc, from, target } = move;
  const $from = doc.resolve(from);
  return target.type === "besideColumn" &&
    isAloneInColumn($from) &&
    $from.before($from.depth - 1) === target.rowPosition
    ? $from.index($from.depth - 1)
    : undefined;
}

/** Whether a move would leave the page as it is. */
function _isSamePlace(move: Move): boolean {
  const { doc, from, target } = move;
  const node = doc.nodeAt(from)!;
  return match(target)
    .with({ type: "insert" }, ({ position }) => {
      return position === from || position === from + node.nodeSize;
    })
    .with({ type: "besideBlock" }, ({ position }) => {
      return position === from;
    })
    .with({ type: "canvas" }, () => {
      return false;
    })
    .with({ type: "besideColumn" }, ({ columnIndex }) => {
      const ownIndex = _getOwnColumnIndex(move);
      return (
        ownIndex !== undefined &&
        (columnIndex === ownIndex || columnIndex === ownIndex + 1)
      );
    })
    .exhaustive();
}

/** The block as it would be at a target, or undefined if it cannot go there. */
function _getFittedBlock(move: Move): ProseMirrorNode | undefined {
  const { doc, from, target } = move;
  const node = doc.nodeAt(from)!;
  const origin = doc.resolve(from).parent;
  const column = doc.type.schema.nodes.column!.createAndFill()!;
  return match(target)
    .with({ type: "insert" }, ({ position }) => {
      const { parent } = doc.resolve(position);
      return BlockFit.fitBlock({ node, parent, origin });
    })
    .with({ type: "besideBlock" }, ({ position }) => {
      const { parent, nodeAfter } = doc.resolve(position);
      const canHoldRow = parent.type.contentMatch.matchType(
        doc.type.schema.nodes.row!,
      );
      const canShare =
        nodeAfter !== null &&
        BlockFit.fitBlock({
          node: nodeAfter,
          parent: column,
          origin: parent,
        }) !== undefined;
      return canHoldRow && canShare
        ? BlockFit.fitBlock({ node, parent: column, origin })
        : undefined;
    })
    .with({ type: "canvas" }, () => {
      const item = doc.type.schema.nodes.canvasItem!.createAndFill()!;
      return BlockFit.fitBlock({ node, parent: item, origin });
    })
    .with({ type: "besideColumn" }, ({ rowPosition }) => {
      const row = doc.nodeAt(rowPosition);
      const hasRoom =
        row !== null &&
        (row.childCount < MAX_ROW_COLUMNS ||
          _getOwnColumnIndex(move) !== undefined);
      return hasRoom
        ? BlockFit.fitBlock({ node, parent: column, origin })
        : undefined;
    })
    .exhaustive();
}

/** What would come of moving the block at `from` to a target. */
function _checkMove(options: Readonly<Move>): "ok" | "same" | "impossible" {
  const { doc, from, target } = options;
  const node = doc.nodeAt(from);
  const targetPosition =
    target.type === "besideColumn" ? target.rowPosition : target.position;
  const isInsideItself =
    node !== null &&
    targetPosition > from &&
    targetPosition < from + node.nodeSize;
  if (!node || isInsideItself) {
    return "impossible";
  }
  return _isSamePlace(options)
    ? "same"
    : _getFittedBlock(options)
      ? "ok"
      : "impossible";
}

/**
 * Selects the block that has just landed at `position`. Taking a row apart
 * replaces a box by one of the other kind, so it looks at the position alone.
 */
function _select({
  tr,
  position,
}: {
  tr: Transaction;
  position: number;
}): void {
  if (tr.doc.nodeAt(position)) {
    tr.setSelection(NodeSelection.create(tr.doc, position));
  }
}

function _moveBlock(
  tr: Transaction,
  options: Readonly<{ from: number; target: BlockDropTarget }>,
): boolean {
  const { from, target } = options;
  const move = { doc: tr.doc, from, target };
  if (_checkMove(move) !== "ok") {
    return false;
  }
  const firstMap = tr.mapping.maps.length;
  if (
    target.type === "besideColumn" &&
    _getOwnColumnIndex(move) !== undefined
  ) {
    const landed = PageRows.moveColumn(tr, {
      ...target,
      from: tr.doc.resolve(from).before(),
    });
    _select({ tr, position: landed });
    return true;
  }
  const landed = placeBlock(tr, { target, node: _getFittedBlock(move)! });
  const placedMap = tr.mapping.maps.length;
  cutBlock(tr, tr.mapping.slice(firstMap).map(from));
  PageRows.normalize(tr);
  _select({ tr, position: tr.mapping.slice(placedMap).map(landed) });
  return true;
}

/** Past the block beside it, or into that when it is a box. */
function _getSiblingTarget(options: {
  tr: Transaction;
  position: number;
  offset: -1 | 1;
  sibling: ProseMirrorNode;
}): BlockDropTarget {
  const { tr, position, offset, sibling } = options;
  const isUp = offset === -1;
  const start = isUp
    ? position - sibling.nodeSize
    : position + tr.doc.nodeAt(position)!.nodeSize;
  const end = start + sibling.nodeSize;
  const inside: BlockDropTarget = {
    type: "insert",
    position: isUp ? end - 1 : start + 1,
  };
  const canEnter =
    BlockFit.isBox(sibling) &&
    _checkMove({ doc: tr.doc, from: position, target: inside }) === "ok";
  return canEnter ? inside : { type: "insert", position: isUp ? start : end };
}

/** Where a block goes when it moves one place up or down, if it can. */
function _getVerticalTarget(options: {
  tr: Transaction;
  position: number;
  offset: -1 | 1;
}): BlockDropTarget | undefined {
  const { tr, position, offset } = options;
  const $position = tr.doc.resolve(position);
  const { parent, depth } = $position;
  const index = $position.index();
  // Up and down on a canvas area is not a matter of order.
  if (CanvasItems.isItem(parent.child(index))) {
    return undefined;
  }
  const sibling = parent.maybeChild(index + offset);
  if (sibling) {
    return _getSiblingTarget({ tr, position, offset, sibling });
  }
  if (depth === 0) {
    return undefined;
  }
  // Out of its box, or out of its column and the row around it.
  const outerDepth = parent.type.name === "column" ? depth - 1 : depth;
  return {
    type: "insert",
    position:
      offset === -1
        ? $position.before(outerDepth)
        : $position.after(outerDepth),
  };
}

/**
 * Every way a block can move on a data page, as edits to one transaction, so
 * each is a single undo step whether it came from a drag, the block menu, or
 * the keyboard. Positions are where a block starts in `tr.doc`. Functions that
 * return a boolean say whether anything changed, and select the block they
 * moved.
 */
export const BlockMoves = {
  /** What would come of a move, before making it. */
  checkMove: _checkMove,

  /** Moves the block at `from` to a drop target. */
  moveBlock: _moveBlock,

  /**
   * Moves a block one place up or down. It goes into a box it meets and out
   * at the other end, past a row it meets, and out of its row past the end of
   * its column.
   */
  moveBlockVertically: (
    tr: Transaction,
    options: Readonly<{ position: number; offset: -1 | 1 }>,
  ): boolean => {
    const target = _getVerticalTarget({ tr, ...options });
    return target !== undefined
      ? _moveBlock(tr, { from: options.position, target })
      : false;
  },

  /**
   * Moves a block to the bottom of the next column of its row, in reading
   * order. In a box in a column, the box stays and the block moves.
   */
  moveBlockSideways: (
    tr: Transaction,
    options: Readonly<{ position: number; side: "before" | "after" }>,
  ): boolean => {
    const { position, side } = options;
    const place = BlockMoves.getColumnPlace(tr.doc, position);
    const index = (place?.index ?? 0) + (side === "before" ? -1 : 1);
    const column = place?.row.maybeChild(index);
    if (!place || !column) {
      return false;
    }
    const columnStart = place.row.children
      .slice(0, index)
      .reduce((start, previous) => {
        return start + previous.nodeSize;
      }, place.rowPosition + 1);
    return _moveBlock(tr, {
      from: position,
      target: {
        type: "insert",
        position: columnStart + column.nodeSize - 1,
      },
    });
  },

  /** The row a block is in and which of its columns, or undefined. */
  getColumnPlace: (
    doc: ProseMirrorNode,
    position: number,
  ):
    | { row: ProseMirrorNode; rowPosition: number; index: number }
    | undefined => {
    const $position = doc.resolve(position);
    const depth = Array.from({ length: $position.depth }, (_, index) => {
      return $position.depth - index;
    }).find((candidate) => {
      return $position.node(candidate).type.name === "row";
    });
    return depth === undefined
      ? undefined
      : {
          row: $position.node(depth),
          rowPosition: $position.before(depth),
          index: $position.index(depth),
        };
  },

  /**
   * Puts a block beside the one above it, or as a last column of the row
   * above it.
   */
  placeBesidePrevious: (tr: Transaction, position: number): boolean => {
    const previous = tr.doc.resolve(position).nodeBefore;
    if (!previous) {
      return false;
    }
    const previousPosition = position - previous.nodeSize;
    return _moveBlock(tr, {
      from: position,
      target:
        previous.type.name === "row"
          ? {
              type: "besideColumn",
              rowPosition: previousPosition,
              columnIndex: previous.childCount,
            }
          : { type: "besideBlock", position: previousPosition, side: "after" },
    });
  },

  /**
   * Adds a copy below a block and returns where it starts. Upkeep gives it
   * ids of its own. A block with a locked one inside has no copy, because the
   * ids in there cannot change.
   */
  duplicateBlock: (tr: Transaction, position: number): number | undefined => {
    const node = tr.doc.nodeAt(position);
    let hasLockedBlock = node?.type.name === "lockedBlock";
    node?.descendants((inner) => {
      hasLockedBlock ||= inner.type.name === "lockedBlock";
    });
    if (!node || hasLockedBlock) {
      return undefined;
    }
    const copyPosition = position + node.nodeSize;
    const canvasPlace = CanvasItems.getPlace({ doc: tr.doc, position });
    tr.insert(
      copyPosition,
      canvasPlace ? CanvasItems.makeCopy(canvasPlace) : node,
    );
    _select({ tr, position: copyPosition });
    return copyPosition;
  },

  /**
   * Removes a block, along with the column it leaves empty. An emptied page or
   * box keeps one blank line to type in.
   */
  removeBlock: (tr: Transaction, position: number): void => {
    if (tr.doc.nodeAt(position)) {
      cutBlock(tr, position);
      PageRows.normalize(tr);
    }
  },
};
