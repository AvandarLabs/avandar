import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { PageMeasure } from "@/views/DataPageView/editor/interactions/PageMeasure";
import { startLayoutDrag } from "@/views/DataPageView/editor/interactions/startLayoutDrag";
import { LayoutStyles } from "@/views/DataPageView/editor/LayoutStyles/LayoutStyles";
import { BlockSizes } from "@/views/DataPageView/layout/BlockSizes/BlockSizes";
import { ColumnWidths } from "@/views/DataPageView/layout/ColumnWidths/ColumnWidths";
import { PageRows } from "@/views/DataPageView/layout/PageRows/PageRows";
import type {
  PageInteractions,
  ResizePreview,
} from "@/views/DataPageView/editor/interactions/createPageInteractions";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import type { EditorView } from "@tiptap/pm/view";

/** How close to a stop a dragged gap has to be, in pixels. */
const SNAP_PX = 10;

/** What Shift with an arrow key moves a gap by: 1% of the row. */
const SMALL_STEP = DataPageDocument.WIDTH_UNITS / 100;

const BADGE_OFFSET_PX = 12;

/** Shares of a row that people know by name. */
const FRACTIONS: Readonly<Record<number, string>> = {
  300: "1/4",
  400: "1/3",
  600: "1/2",
  800: "2/3",
  900: "3/4",
};

/** The gap between a column and the one before it. */
type Gap = {
  rowPosition: number;

  /** Which column of the row is before the gap. */
  index: number;
};

type GapOptions = {
  view: EditorView;

  /** Where the column after the gap starts. */
  columnPosition: number;
};

/** A gap on screen when a drag starts, and how width units map to pixels. */
type MeasuredGap = Gap & {
  widths: readonly number[];
  inlineDirection: -1 | 1;
  boundary: number;
  centerX: number;
  box: DOMRect;
  unitsPerPixel: number;
};

function _findGap({ view, columnPosition }: GapOptions): Gap {
  const $column = view.state.doc.resolve(columnPosition);
  return { rowPosition: $column.before(), index: $column.index() - 1 };
}

function _describeShare(width: number): string {
  return (
    FRACTIONS[width] ??
    i18n.number(width / DataPageDocument.WIDTH_UNITS, { style: "percent" })
  );
}

/** The widths on both sides of a gap in words, such as "2/3 and 1/3". */
function _describeWidths(options: {
  widths: readonly number[];
  index: number;
}): string {
  const { widths, index } = options;
  const first = _describeShare(widths[index]!);
  const second = _describeShare(widths[index + 1]!);
  return t`${first} and ${second}`;
}

function _getWidths(options: {
  doc: ProseMirrorNode;
  rowPosition: number;
}): number[] {
  return PageRows.getColumnWidths(options.doc.nodeAt(options.rowPosition)!);
}

function _measureGap(
  options: GapOptions & { gap: HTMLElement },
): MeasuredGap | undefined {
  const { view, gap } = options;
  const { doc } = view.state;
  const { rowPosition, index } = _findGap(options);
  const row = PageMeasure.getNodeElement({ view, position: rowPosition });
  if (!row) {
    return undefined;
  }
  const columns = [...row.querySelectorAll(":scope > [data-page-column]")];
  const contentWidth = columns.reduce((sum, column) => {
    return sum + column.getBoundingClientRect().width;
  }, 0);
  if (contentWidth === 0) {
    return undefined;
  }
  const widths = _getWidths({ doc, rowPosition });
  const gapBox = gap.getBoundingClientRect();
  return {
    rowPosition,
    index,
    widths,
    inlineDirection: PageMeasure.getPageDirection(view) === "rtl" ? -1 : 1,
    boundary: ColumnWidths.getBoundaries(widths)[index]!,
    centerX: gapBox.left + gapBox.width / 2,
    box: row.getBoundingClientRect(),
    unitsPerPixel: DataPageDocument.WIDTH_UNITS / contentWidth,
  };
}

function _makePreview(options: {
  gap: MeasuredGap;
  boundary: number;
  isOnStop: boolean;
}): ResizePreview {
  const { gap, boundary, isOnStop } = options;
  const { box, unitsPerPixel, inlineDirection, widths, index } = gap;
  const moved = ColumnWidths.withMovedBoundary({ widths, index, boundary });
  const movedBy = ColumnWidths.getBoundaries(moved)[index]! - gap.boundary;
  const left = gap.centerX + (movedBy / unitsPerPixel) * inlineDirection;
  return {
    badge: {
      left,
      top: box.top - BADGE_OFFSET_PX,
      text: _describeWidths({ widths: moved, index }),
    },
    guide: isOnStop
      ? { left: left - 0.5, top: box.top, width: 1, height: box.height }
      : undefined,
  };
}

function _startDrag(
  options: GapOptions &
    Readonly<{
      interactions: PageInteractions;
      gap: HTMLElement;
      event: PointerEvent;
    }>,
): void {
  const { view, interactions, event } = options;
  if (!view.editable) {
    return;
  }
  const { doc } = view.state;
  const gap = _measureGap(options);
  if (!gap) {
    return;
  }
  const snapPoints = BlockSizes.getGapStops(doc, gap);
  startLayoutDrag({
    view,
    event,
    cursor: "col-resize",
    getChanges: ({ delta, isAltPressed }) => {
      const { boundary, snap } = ColumnWidths.getSnappedBoundary({
        widths: gap.widths,
        index: gap.index,
        boundary:
          gap.boundary + delta.x * gap.inlineDirection * gap.unitsPerPixel,
        snapPoints,
        snapDistance: isAltPressed ? 0 : SNAP_PX * gap.unitsPerPixel,
      });
      interactions.showResize(
        _makePreview({ gap, boundary, isOnStop: snap !== undefined }),
      );
      return BlockSizes.getGapChanges(doc, { ...gap, boundary });
    },
    onEnd: () => {
      interactions.showResize(undefined);
    },
  });
}

function _moveByKey(options: GapOptions & { event: KeyboardEvent }): boolean {
  const { view, event } = options;
  if (!view.editable) {
    return false;
  }
  if (!["ArrowLeft", "ArrowRight"].includes(event.key)) {
    return false;
  }
  const { doc } = view.state;
  const { rowPosition, index } = _findGap(options);
  const widths = _getWidths({ doc, rowPosition });
  const isTowardsEnd =
    (event.key === "ArrowRight") ===
    (PageMeasure.getPageDirection(view) === "ltr");
  const current = ColumnWidths.getBoundaries(widths)[index]!;
  const boundary = event.shiftKey
    ? current + (isTowardsEnd ? SMALL_STEP : -SMALL_STEP)
    : ColumnWidths.getNextStop({
        widths,
        index,
        snapPoints: BlockSizes.getGapStops(doc, { rowPosition, index }),
        side: isTowardsEnd ? "after" : "before",
      });
  const changes =
    boundary === undefined
      ? []
      : BlockSizes.getGapChanges(doc, { rowPosition, index, boundary });
  if (changes.length > 0) {
    LayoutStyles.commit(view, {
      changes,
      burst: `gap-${rowPosition}-${index}`,
    });
  }
  return true;
}

/**
 * What the gap between two columns does. A drag stops at quarters and thirds
 * unless Alt is held, and arrow keys go from one stop to the next.
 * `ColumnNodeView` draws it.
 */
export const ColumnGap = {
  /** Follows a press on the gap until it is released. */
  startDrag: (
    options: Readonly<
      GapOptions & {
        gap: HTMLElement;
        event: PointerEvent;
        interactions: PageInteractions;
      }
    >,
  ): void => {
    _startDrag(options);
  },

  /** Moves the gap for an arrow key. False for any other key. */
  moveByKey: (
    options: Readonly<GapOptions & { event: KeyboardEvent }>,
  ): boolean => {
    return _moveByKey(options);
  },

  /** Where the gap is, in percent and in words, for assistive technology. */
  describe: (
    options: Readonly<GapOptions>,
  ): { percent: number; text: string } => {
    const { rowPosition, index } = _findGap(options);
    const widths = _getWidths({ doc: options.view.state.doc, rowPosition });
    const boundary = ColumnWidths.getBoundaries(widths)[index] ?? 0;
    return {
      percent: Math.round((boundary / DataPageDocument.WIDTH_UNITS) * 100),
      text: _describeWidths({ widths, index }),
    };
  },
};
