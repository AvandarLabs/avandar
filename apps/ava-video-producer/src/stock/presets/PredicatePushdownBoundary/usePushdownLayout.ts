import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  PUSHDOWN_BADGE,
  PUSHDOWN_SOURCE,
  PUSHDOWN_TRAY,
  PUSHDOWN_USUAL_SIZE,
} from "./pushdownPlaces.constants";
import type { Input } from "./PredicatePushdownBoundary.schema";

/** The room of labels that stand beside each other. */
export type PushdownBand = {
  /** The first baseline, for the usual type size. */
  y: number;
  bottom: number;
  maxLines: number;
};

/** Where everything stands from top to bottom. */
export type PushdownLayout = {
  badge: PushdownBand & { height: number };
  /** The name of the values, over them. */
  head: PushdownBand;
  rowsTop: number;
  /** From one row to the next. */
  pitch: number;
  /** The names of the counts, and the counts. */
  countNames: PushdownBand;
  counts: PushdownBand;
  bottom: number;
};

/** Text with the width of its column. */
type Label = { text: string; width: number };

const MOST_LINES = 4;
/** One line has room for a larger step of the theme, several do not. */
const BAND = { single: 24, padding: 8, line: 15.6, baseline: 12 };
const BADGE_PADDING = 4;
const GAP = { head: 4, rows: 2, counts: 8 };
/** The lowest edge of the scene, and the most one row takes. */
const STAGE_BOTTOM = 594;
const MOST_PITCH = 46;

/** The words of the condition, with its unit. */
export function getConditionText({
  predicate: { operator, threshold },
  metric: { unit },
}: Readonly<Pick<Input, "predicate" | "metric">>): string {
  return `${operator} ${threshold} ${unit}`;
}

function _getHeight(numLines: number): number {
  return numLines === 1 ? BAND.single : BAND.padding + BAND.line * numLines;
}

/** Labels that start at one height, with as many lines as one of them needs. */
function _getBand({
  top,
  numLines,
}: Readonly<{ top: number; numLines: number }>): PushdownBand {
  return {
    y: top + BAND.baseline,
    bottom: top + _getHeight(numLines),
    maxLines: numLines,
  };
}

/** Every group of labels that share a band. */
function _getLabels(
  input: Input,
): Record<"badge" | "head" | "names" | "counts", Label[]> {
  const { metric, labels, rows, showTotals } = input;
  const { key, value } = PUSHDOWN_SOURCE;
  const total = `${rows.length} ${metric.rowUnit}`;
  const query = PUSHDOWN_TRAY.width - 2 * PUSHDOWN_TRAY.inset;
  return {
    badge: [
      {
        text: getConditionText(input),
        width: PUSHDOWN_BADGE.width - 2 * PUSHDOWN_BADGE.inset,
      },
      { text: labels.condition, width: key.width },
    ],
    head: [{ text: metric.label, width: value.width }],
    names: [
      { text: labels.source, width: key.width },
      { text: labels.retained, width: value.width },
      { text: labels.transferred, width: query },
    ],
    // Every count has one digit, so all break as this one does.
    counts: [key.width, value.width, query].flatMap((width) => {
      return showTotals ? [{ text: total, width }] : [];
    }),
  };
}

/**
 * Stacks condition, rows and counts right under each other, as high as their
 * words need, so that a camera that looks closely finds them together.
 */
export function usePushdownLayout(input: Input): PushdownLayout {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { badge, head, names, counts } = _getLabels(input);
  const getNumLines = (labels: readonly Label[]): number => {
    const lines = labels.map((label) => {
      const layout = getRoomyLabelLayout({
        ...{ ...label, role, maxLines: MOST_LINES },
        fontSize: PUSHDOWN_USUAL_SIZE,
      });
      return layout ? getTextLinesFromLayout(layout).length : MOST_LINES;
    });
    return Math.max(1, ...lines);
  };
  const { top } = PUSHDOWN_BADGE;
  const badgeBand = _getBand({
    top: top + BADGE_PADDING,
    numLines: getNumLines(badge),
  });
  const headBand = _getBand({
    top: badgeBand.bottom + BADGE_PADDING + GAP.head,
    numLines: getNumLines(head),
  });
  const rowsTop = headBand.bottom + GAP.rows;
  const [nameLines, countLines] = [getNumLines(names), getNumLines(counts)];
  const countsHeight = _getHeight(nameLines) + _getHeight(countLines);
  const pitch = Math.min(
    MOST_PITCH,
    (STAGE_BOTTOM - GAP.counts - countsHeight - rowsTop) / input.rows.length,
  );
  const namesTop = rowsTop + pitch * input.rows.length + GAP.counts;
  const countNames = _getBand({ top: namesTop, numLines: nameLines });
  const countBand = _getBand({ top: countNames.bottom, numLines: countLines });
  return {
    badge: { ...badgeBand, height: badgeBand.bottom + BADGE_PADDING - top },
    head: headBand,
    ...{ rowsTop, pitch, countNames, counts: countBand },
    bottom: countBand.bottom,
  };
}
