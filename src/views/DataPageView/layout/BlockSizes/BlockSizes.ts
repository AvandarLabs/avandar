import { match } from "ts-pattern";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { BlockMoves } from "@/views/DataPageView/layout/BlockMoves/BlockMoves";
import { getBlockHeights } from "@/views/DataPageView/layout/BlockSizes/getBlockHeights";
import { CanvasItems } from "@/views/DataPageView/layout/CanvasItems/CanvasItems";
import { makeItemStepChangesFromDocument } from "@/views/DataPageView/layout/CanvasItems/makeItemStepChangesFromDocument";
import { ColumnWidths } from "@/views/DataPageView/layout/ColumnWidths/ColumnWidths";
import { getNearbyRowStopsFromDocument } from "@/views/DataPageView/layout/getNearbyRowStopsFromDocument/getNearbyRowStopsFromDocument";
import { PageRows } from "@/views/DataPageView/layout/PageRows/PageRows";
import type { SnapPoint } from "@/views/DataPageView/layout/ColumnWidths/ColumnWidths";
import type { LayoutChange } from "@/views/DataPageView/layout/LayoutChange.types";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";

/** One step wider or narrower: a twelfth of the row. */
const WIDTH_STEP = DataPageDocument.WIDTH_UNITS / 12;
const HEIGHT_STEP_PX = 40;
const SPACE_STEP_PX = 8;
const MAX_SPACE_PX = 400;

/** One step of a resize, as the block menu offers it. */
export type SizeStep =
  | "wider"
  | "narrower"
  | "taller"
  | "shorter"
  | "moreSpace"
  | "lessSpace";

function _getHeightChanges(
  doc: ProseMirrorNode,
  options: Readonly<{ position: number; height: number }>,
): LayoutChange[] {
  const { position } = options;
  const heights = getBlockHeights(doc.nodeAt(position)!);
  if (!heights) {
    return [];
  }
  const height = Math.round(Math.max(options.height, heights.minHeight));
  return height === heights.height
    ? []
    : [{ position, attributes: { height } }];
}

/**
 * Where the space above a block is kept. The first block of a column shares
 * its line with other columns, so its space belongs to the whole row.
 */
function _getSpacedPosition(options: {
  doc: ProseMirrorNode;
  position: number;
}): number {
  const $position = options.doc.resolve(options.position);
  return $position.parent.type.name === "column" && $position.index() === 0
    ? $position.before(-1)
    : options.position;
}

function _getSpaceAbove(
  doc: ProseMirrorNode,
  position: number,
): number | undefined {
  const node = doc.nodeAt(_getSpacedPosition({ doc, position }));
  return node && "spaceAbove" in node.attrs
    ? (node.attrs.spaceAbove ?? 0)
    : undefined;
}

function _getSpaceChanges(
  doc: ProseMirrorNode,
  options: Readonly<{ position: number; spaceAbove: number }>,
): LayoutChange[] {
  const current = _getSpaceAbove(doc, options.position);
  const spaceAbove = Math.round(
    Math.min(Math.max(options.spaceAbove, 0), MAX_SPACE_PX),
  );
  return current === undefined || current === spaceAbove
    ? []
    : [
        {
          position: _getSpacedPosition({ doc, position: options.position }),
          attributes: { spaceAbove: spaceAbove === 0 ? null : spaceAbove },
        },
      ];
}

function _getWidthChanges(options: {
  row: ProseMirrorNode;
  rowPosition: number;
  widths: readonly number[];
}): LayoutChange[] {
  const { row, rowPosition, widths } = options;
  const changes: LayoutChange[] = [];
  row.forEach((column, offset, index) => {
    const width = widths[index]!;
    if (width !== column.attrs.width) {
      changes.push({
        position: rowPosition + 1 + offset,
        attributes: { width },
      });
    }
  });
  return changes;
}

/** Moves the gap after one column of a row. */
function _getGapChanges(
  doc: ProseMirrorNode,
  options: Readonly<{ rowPosition: number; index: number; boundary: number }>,
): LayoutChange[] {
  const { rowPosition, index, boundary } = options;
  const row = doc.nodeAt(rowPosition)!;
  return _getWidthChanges({
    row,
    rowPosition,
    widths: ColumnWidths.withMovedBoundary({
      widths: PageRows.getColumnWidths(row),
      index,
      boundary,
    }),
  });
}

/** Widens a block's column against the next one, or the last one's previous. */
function _getColumnStepChanges(options: {
  doc: ProseMirrorNode;
  position: number;
  delta: number;
}): LayoutChange[] {
  const { doc, position, delta } = options;
  const place = BlockMoves.getColumnPlace(doc, position);
  if (!place) {
    return [];
  }
  const { row, rowPosition, index } = place;
  const isLast = index === row.childCount - 1;
  const gapIndex = isLast ? index - 1 : index;
  const boundary = ColumnWidths.getBoundaries(PageRows.getColumnWidths(row))[
    gapIndex
  ]!;
  return _getGapChanges(doc, {
    rowPosition,
    index: gapIndex,
    boundary: boundary + (isLast ? -delta : delta),
  });
}

function _getStepChanges(
  doc: ProseMirrorNode,
  options: Readonly<{ position: number; step: SizeStep }>,
): LayoutChange[] {
  const { position, step } = options;
  if (CanvasItems.isItem(doc.nodeAt(position)!)) {
    return makeItemStepChangesFromDocument({ doc, position, step });
  }
  const { height = 0 } = getBlockHeights(doc.nodeAt(position)!) ?? {};
  const spaceAbove = _getSpaceAbove(doc, position) ?? 0;
  return match(step)
    .with("wider", () => {
      return _getColumnStepChanges({ doc, position, delta: WIDTH_STEP });
    })
    .with("narrower", () => {
      return _getColumnStepChanges({ doc, position, delta: -WIDTH_STEP });
    })
    .with("taller", () => {
      return _getHeightChanges(doc, {
        position,
        height: height + HEIGHT_STEP_PX,
      });
    })
    .with("shorter", () => {
      return _getHeightChanges(doc, {
        position,
        height: height - HEIGHT_STEP_PX,
      });
    })
    .with("moreSpace", () => {
      return _getSpaceChanges(doc, {
        position,
        spaceAbove: spaceAbove + SPACE_STEP_PX,
      });
    })
    .with("lessSpace", () => {
      return _getSpaceChanges(doc, {
        position,
        spaceAbove: spaceAbove - SPACE_STEP_PX,
      });
    })
    .exhaustive();
}

/**
 * Works out what a resize changes on the page, for `LayoutStyles` to show and
 * then save. Dragging a handle and choosing a step in the block menu go through
 * the same limits. An empty list means the size stays as it is.
 */
export const BlockSizes = {
  /** The height a block has now, or undefined when it fits its text. */
  getHeight: (node: ProseMirrorNode): number | undefined => {
    return getBlockHeights(node)?.height;
  },

  /** The extra space above a block, or undefined when it cannot have any. */
  getSpaceAbove: _getSpaceAbove,

  /** Sets a gadget's height, but not below its least. */
  getHeightChanges: _getHeightChanges,

  /** Sets the space above a block, or above the whole row it begins. */
  getSpaceChanges: _getSpaceChanges,

  /** Moves the gap after the column at `index` of a row. */
  getGapChanges: _getGapChanges,

  /**
   * Where the gap after the column at `index` of a row stops: at common
   * splits, and in line with the rows above and below that are near enough.
   */
  getGapStops: (
    doc: ProseMirrorNode,
    options: Readonly<{
      rowPosition: number;
      index: number;
      isNear: (rowPosition: number) => boolean;
    }>,
  ): SnapPoint[] => {
    const widths = PageRows.getColumnWidths(doc.nodeAt(options.rowPosition)!);
    return ColumnWidths.withRowStops({
      widths,
      index: options.index,
      rowStops: getNearbyRowStopsFromDocument({ doc, ...options }),
    });
  },

  /** Makes all columns of a row equally wide. */
  getEqualWidthChanges: (
    doc: ProseMirrorNode,
    rowPosition: number,
  ): LayoutChange[] => {
    const row = doc.nodeAt(rowPosition)!;
    const widths = ColumnWidths.makeEqual(row.childCount);
    return _getWidthChanges({ row, rowPosition, widths });
  },

  /** Takes one step from the block menu. */
  getStepChanges: _getStepChanges,
};
