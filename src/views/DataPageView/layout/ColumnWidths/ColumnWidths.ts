import { constant, prop, valEq } from "@avandar/utils";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";

const FULL_ROW = DataPageDocument.WIDTH_UNITS;

/** The narrowest a column can be made: a tenth of the row. */
const MIN_COLUMN_WIDTH = FULL_ROW / 10;

/** Quarters and thirds of a row. */
const FRACTION_BOUNDARIES = [300, 400, 600, 800, 900];

/** The most columns someone can make. A row that has more is kept. */
export const MAX_ROW_COLUMNS = 6;

/** A place on a row where the gap between two columns stops. */
export type SnapPoint = {
  /** From the start of the row, in width units. */
  boundary: number;
  source: "fraction" | "row";

  /** The rows that have a gap there, for `source: "row"`. */
  rowPositions?: number[];
};

/** A gap: the one after the column at `index`. */
type Gap = { widths: readonly number[]; index: number };

function _sum(widths: readonly number[]): number {
  return widths.reduce((total, width) => {
    return total + width;
  }, 0);
}

/** Takes from the widest column what the ones scaled to nothing need. */
function _withoutZeros(widths: readonly number[]): number[] {
  const missing = widths.filter(valEq(0)).length;
  const widestIndex = widths.indexOf(Math.max(...widths));
  return widths.map((width, index) => {
    return index === widestIndex ? width - missing : Math.max(width, 1);
  });
}

/**
 * Scales widths to whole numbers that add up to exactly `total`. What
 * rounding down leaves over goes to the widths that lost the most.
 */
function _scaleToTotal(options: {
  widths: readonly number[];
  total: number;
}): number[] {
  const { widths, total } = options;
  const sum = _sum(widths);
  const shares = widths.map((width) => {
    return sum > 0 ? (width / sum) * total : total / widths.length;
  });
  const wholeShares = shares.map(Math.floor);
  const leftover = total - _sum(wholeShares);
  const indexesByLoss = shares
    .map((share, index) => {
      return { index, loss: share - Math.floor(share) };
    })
    .sort((first, second) => {
      return second.loss - first.loss;
    })
    .map(prop("index"));
  return _withoutZeros(
    wholeShares.map((share, index) => {
      return indexesByLoss.indexOf(index) < leftover ? share + 1 : share;
    }),
  );
}

/** Where a gap is, and how far it can go before a column is too narrow. */
type GapRange = {
  start: number;
  boundary: number;
  end: number;
  min: number;
  max: number;
};

function _getRange({ widths, index }: Gap): GapRange {
  const width = widths[index] ?? 0;
  const nextWidth = widths[index + 1] ?? 0;
  const start = _sum(widths.slice(0, index));
  const end = start + width + nextWidth;
  // Keep both neighbors adjustable when imported columns start below a tenth.
  const minimum =
    widths.length > MAX_ROW_COLUMNS
      ? Math.max(1, Math.floor(FULL_ROW / (2 * widths.length)))
      : MIN_COLUMN_WIDTH;
  return {
    start,
    boundary: start + width,
    end,
    // A column that is already narrower stays as it is.
    min: start + Math.min(minimum, width),
    max: end - Math.min(minimum, nextWidth),
  };
}

/**
 * Where a gap stops in a row that stands alone: at quarters and thirds, and
 * where the two columns beside it are equal.
 */
function _getSnapPoints(gap: Readonly<Gap>): SnapPoint[] {
  const { start, end, min, max } = _getRange(gap);
  return [...new Set([...FRACTION_BOUNDARIES, Math.round((start + end) / 2)])]
    .filter((boundary) => {
      return boundary >= min && boundary <= max;
    })
    .sort((first, second) => {
      return first - second;
    })
    .map((boundary) => {
      return { boundary, source: "fraction" };
    });
}

/** The nearest stop to a dragged gap, if it is close enough to one. */
function _getSnappedBoundary(
  options: Readonly<
    Gap & {
      boundary: number;
      snapPoints: readonly SnapPoint[];

      /** In width units. 0 turns stops off. */
      snapDistance: number;
    }
  >,
): { boundary: number; snap: SnapPoint | undefined } {
  const { boundary, snapPoints, snapDistance } = options;
  const { min, max } = _getRange(options);
  // Leave room for continuous movement even when the whole range is only a
  // few pixels.
  const distance = Math.min(snapDistance, (max - min) / 8);
  const snap = snapPoints
    .filter((point) => {
      return Math.abs(point.boundary - boundary) < distance;
    })
    .sort((first, second) => {
      return (
        Math.abs(first.boundary - boundary) -
        Math.abs(second.boundary - boundary)
      );
    })[0];
  return { boundary: snap?.boundary ?? Math.round(boundary), snap };
}

/**
 * Works out the widths of a row's columns when one is added, removed, or
 * resized. Widths are whole numbers out of `DataPageDocument.WIDTH_UNITS`, and
 * a row's always add up to it. A drag, the keyboard, and the block menu all go
 * through these.
 */
export const ColumnWidths = {
  /** Scales widths to fill a row, keeping their proportions. */
  toFullRow: (widths: readonly number[]): number[] => {
    return _scaleToTotal({ widths, total: FULL_ROW });
  },

  /** The same width for every column, as closely as whole numbers allow. */
  makeEqual: (count: number): number[] => {
    return _scaleToTotal({
      widths: Array.from({ length: count }, constant(1)),
      total: FULL_ROW,
    });
  },

  /** Where each gap between columns falls, from the row's start. */
  getBoundaries: (widths: readonly number[]): number[] => {
    return widths.slice(1).map((_width, index) => {
      return _sum(widths.slice(0, index + 1));
    });
  },

  /** Widths after a column with an equal share is added at `index`. */
  withInsertedColumn: (
    options: Readonly<{ widths: readonly number[]; index: number }>,
  ): number[] => {
    const { widths, index } = options;
    const insertedWidth = Math.round(FULL_ROW / (widths.length + 1));
    return _scaleToTotal({
      widths,
      total: FULL_ROW - insertedWidth,
    }).toSpliced(index, 0, insertedWidth);
  },

  /** Where a gap stops in a row that stands alone. */
  getSnapPoints: _getSnapPoints,

  /**
   * Where a gap stops when other rows are near. Lining up with one of them
   * comes before a common split at the same place.
   */
  withRowStops: (
    options: Readonly<Gap & { rowStops: readonly SnapPoint[] }>,
  ): SnapPoint[] => {
    const { rowStops, ...gap } = options;
    const { min, max } = _getRange(gap);
    const reachable = rowStops.filter(({ boundary }) => {
      return boundary >= min && boundary <= max;
    });
    const taken = reachable.map(({ boundary }) => {
      return boundary;
    });
    return [
      ...reachable,
      ..._getSnapPoints(gap).filter(({ boundary }) => {
        return !taken.includes(boundary);
      }),
    ].sort((first, second) => {
      return first.boundary - second.boundary;
    });
  },

  /** The nearest stop to a dragged gap, or the gap itself. */
  getSnappedBoundary: _getSnappedBoundary,

  /** The next stop on one side of a gap, for moving it by keyboard. */
  getNextStop: (
    options: Readonly<
      Gap & { snapPoints: readonly SnapPoint[]; side: "before" | "after" }
    >,
  ): number | undefined => {
    const { snapPoints, side } = options;
    const { boundary } = _getRange(options);
    const stops = snapPoints.map(prop("boundary")).sort((first, second) => {
      return first - second;
    });
    return side === "after"
      ? stops.find((stop) => {
          return stop > boundary;
        })
      : stops.findLast((stop) => {
          return stop < boundary;
        });
  },

  /** Widths after a gap moves. Only the two columns beside it change. */
  withMovedBoundary: (
    options: Readonly<Gap & { boundary: number }>,
  ): number[] => {
    const { widths, index } = options;
    const { start, end, min, max } = _getRange(options);
    const boundary = Math.min(Math.max(Math.round(options.boundary), min), max);
    return widths.with(index, boundary - start).with(index + 1, end - boundary);
  },
};
