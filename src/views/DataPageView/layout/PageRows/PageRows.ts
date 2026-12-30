import { Fragment, Slice } from "@tiptap/pm/model";
import { ReplaceAroundStep } from "@tiptap/pm/transform";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { BlockFit } from "@/views/DataPageView/layout/BlockMoves/BlockFit";
import { ColumnWidths } from "@/views/DataPageView/layout/ColumnWidths/ColumnWidths";
import { setBlockAttributes } from "@/views/DataPageView/layout/setBlockAttributes/setBlockAttributes";
import type { BlockSide } from "@/views/DataPageView/layout/PageGeometry.types";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

const HALF_ROW = DataPageDocument.WIDTH_UNITS / 2;

function _getColumnWidths(row: ProseMirrorNode): number[] {
  return row.children.map((column) => {
    return column.attrs.width;
  });
}

/** Where the column at `index` starts, or the row's end past the last. */
function _getColumnPosition(options: {
  row: ProseMirrorNode;
  rowPosition: number;
  index: number;
}): number {
  const { row, rowPosition, index } = options;
  return row.children.slice(0, index).reduce((position, column) => {
    return position + column.nodeSize;
  }, rowPosition + 1);
}

function _setColumnWidths(
  tr: Transaction,
  options: Readonly<{ rowPosition: number; widths: readonly number[] }>,
): void {
  const row = tr.doc.nodeAt(options.rowPosition);
  row?.forEach((column, offset, index) => {
    const width = options.widths[index];
    if (width !== undefined && width !== column.attrs.width) {
      setBlockAttributes(tr, {
        position: options.rowPosition + 1 + offset,
        attributes: { width },
      });
    }
  });
}

/** Replaces a row of one column with the blocks in it. */
function _unwrapRow(options: { tr: Transaction; rowPosition: number }): void {
  const { tr, rowPosition } = options;
  const row = tr.doc.nodeAt(rowPosition)!;
  const rowEnd = rowPosition + row.nodeSize;
  tr.step(
    new ReplaceAroundStep(
      rowPosition,
      rowEnd,
      rowPosition + 2,
      rowEnd - 2,
      Slice.empty,
      0,
      true,
    ),
  );
  const first = tr.doc.nodeAt(rowPosition);
  if (row.attrs.spaceAbove !== null && first?.attrs.spaceAbove === null) {
    const { spaceAbove } = row.attrs;
    setBlockAttributes(tr, {
      position: rowPosition,
      attributes: { spaceAbove },
    });
  }
}

/** Keeps a row of one column a row, with a blank column beside it. */
function _addBlankColumn(options: {
  tr: Transaction;
  rowPosition: number;
}): void {
  const { tr, rowPosition } = options;
  const { column, paragraph } = tr.doc.type.schema.nodes;
  const rowEnd = rowPosition + tr.doc.nodeAt(rowPosition)!.nodeSize - 1;
  tr.insert(rowEnd, column!.create({ width: HALF_ROW }, paragraph!.create()));
  _setColumnWidths(tr, { rowPosition, widths: [HALF_ROW, HALF_ROW] });
}

function _repairRow(options: { tr: Transaction; rowPosition: number }): void {
  const { tr, rowPosition } = options;
  const row = tr.doc.nodeAt(rowPosition)!;
  if (row.childCount === 1) {
    if (BlockFit.canLeaveCell(row.child(0))) {
      _unwrapRow(options);
    } else {
      _addBlankColumn(options);
    }
    return;
  }
  const widths = _getColumnWidths(row);
  const total = widths.reduce((sum, width) => {
    return sum + width;
  }, 0);
  if (total !== DataPageDocument.WIDTH_UNITS) {
    _setColumnWidths(tr, {
      rowPosition,
      widths: ColumnWidths.toFullRow(widths),
    });
  }
}

/** Where the nodes with a name start, leaving out what is inside rows. */
function _findPositions(options: {
  doc: ProseMirrorNode;
  name: string;
}): number[] {
  const positions: number[] = [];
  options.doc.descendants((node, position) => {
    if (node.type.name === options.name) {
      positions.push(position);
    }
    return BlockFit.isBox(node);
  });
  return positions;
}

/** Turns a box on the page, and the boxes in it, into ones for a column. */
function _toCellBoxes(options: { tr: Transaction; position: number }): void {
  const { tr, position } = options;
  const { container, cellContainer } = tr.doc.type.schema.nodes;
  const target = tr.doc.nodeAt(position)!;
  const boxes = target.type === container ? [position] : [];
  target.descendants((node, offset) => {
    if (node.type === container) {
      boxes.push(position + 1 + offset);
    }
  });
  // The innermost first, because a cell box only holds cell boxes.
  boxes.reverse().forEach((boxPosition) => {
    tr.setNodeMarkup(
      boxPosition,
      cellContainer,
      tr.doc.nodeAt(boxPosition)!.attrs,
    );
  });
}

/**
 * The edits to rows that every way of arranging a page is built from.
 * `BlockMoves` uses them to move blocks, and resizing uses the widths.
 */
export const PageRows = {
  /** The widths of a row's columns, in order. */
  getColumnWidths: _getColumnWidths,

  /** Sets the widths of a row's columns, in order. */
  setColumnWidths: _setColumnWidths,

  /**
   * Repairs rows after any edit. A row left with one column becomes plain
   * blocks, widths that no longer fill the row are scaled to fit, and a box
   * that came out of a column becomes one that can hold rows.
   */
  normalize: (tr: Transaction): void => {
    // Last first, so that a repair does not shift the ones still to do.
    _findPositions({ doc: tr.doc, name: "row" })
      .reverse()
      .forEach((rowPosition) => {
        _repairRow({ tr, rowPosition });
      });
    _findPositions({ doc: tr.doc, name: "cellContainer" }).forEach(
      (position) => {
        tr.setNodeMarkup(
          position,
          tr.doc.type.schema.nodes.container,
          tr.doc.nodeAt(position)!.attrs,
        );
      },
    );
  },

  /** Whether a column or box holds nothing but a blank line. */
  isOpenSpot: (node: ProseMirrorNode): boolean => {
    const line = node.childCount === 1 ? node.child(0) : undefined;
    return (
      node.type.name !== "doc" &&
      line?.type.name === "paragraph" &&
      line.content.size === 0
    );
  },

  /**
   * Makes a row of the block at `position` and `content` beside it. Returns
   * where the content landed. The block stays where it is in the document, so
   * whatever is open in it stays open.
   */
  wrapBeside: (
    tr: Transaction,
    options: Readonly<{ position: number; side: BlockSide; content: Fragment }>,
  ): number => {
    const { position, side, content } = options;
    const { row, column } = tr.doc.type.schema.nodes;
    _toCellBoxes({ tr, position });
    const target = tr.doc.nodeAt(position)!;
    // The space above belongs to the line, so the new row takes it over.
    const { spaceAbove = null } = target.attrs;
    if (spaceAbove !== null) {
      setBlockAttributes(tr, { position, attributes: { spaceAbove: null } });
    }
    const added = column!.create({ width: HALF_ROW }, content);
    const emptyColumn = column!.create({ width: HALF_ROW });
    const isBefore = side === "before";
    const columns = isBefore ? [added, emptyColumn] : [emptyColumn, added];
    const end = position + target.nodeSize;
    tr.step(
      new ReplaceAroundStep(
        position,
        end,
        position,
        end,
        new Slice(Fragment.from(row!.create({ spaceAbove }, columns)), 0, 0),
        isBefore ? added.nodeSize + 2 : 2,
      ),
    );
    return isBefore ? position + 2 : end + 4;
  },

  /**
   * Adds a column to a row, taking an equal share from the others. Returns
   * where the content landed.
   */
  insertColumn: (
    tr: Transaction,
    options: Readonly<{
      rowPosition: number;
      columnIndex: number;
      content: Fragment;
    }>,
  ): number => {
    const { rowPosition, columnIndex, content } = options;
    const row = tr.doc.nodeAt(rowPosition)!;
    const widths = ColumnWidths.withInsertedColumn({
      widths: _getColumnWidths(row),
      index: columnIndex,
    });
    const position = _getColumnPosition({
      row,
      rowPosition,
      index: columnIndex,
    });
    const column = tr.doc.type.schema.nodes.column!;
    tr.insert(position, column.create({ width: widths[columnIndex] }, content));
    _setColumnWidths(tr, { rowPosition, widths });
    return position + 1;
  },

  /**
   * Moves a whole column within its row and returns its first block position.
   */
  moveColumn: (
    tr: Transaction,
    options: Readonly<{
      /** Where the column starts. */
      from: number;
      rowPosition: number;
      columnIndex: number;
    }>,
  ): number => {
    const { from, rowPosition, columnIndex } = options;
    const column = tr.doc.nodeAt(from)!;
    const row = tr.doc.nodeAt(rowPosition)!;
    const firstMap = tr.mapping.maps.length;
    const insertAt = _getColumnPosition({
      row,
      rowPosition,
      index: columnIndex,
    });
    tr.insert(insertAt, column);
    const insertedMap = tr.mapping.maps.length;
    const deleteFrom = tr.mapping.slice(firstMap).map(from);
    tr.delete(deleteFrom, deleteFrom + column.nodeSize);
    return tr.mapping.slice(insertedMap).map(insertAt) + 1;
  },
};
