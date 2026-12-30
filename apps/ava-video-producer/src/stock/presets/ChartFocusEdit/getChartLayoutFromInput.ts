import { prop } from "@avandar/utils";
import { getNumberSpanFromRole } from "./getNumberSpanFromRole";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { Input } from "./ChartFocusEdit.schema";

/** Where one bar stands, and its number before and after it has moved. */
export type ChartRowLayout = {
  /** The middle of the bar. */
  centerY: number;
  barWidth: number;
  number: {
    /** The left edge of the number in the rail on the right. */
    railX: number;
    /** Its left edge just past the end of the bar. */
    barX: number;
    /** Its box, a little wider and higher than its figures. */
    box: { width: number; above: number; below: number };
  };
};

/** The geometry of one chart, the same on every frame and treatment. */
export type ChartLayout = {
  plot: { left: number; right: number; top: number; bottom: number };
  rows: ChartRowLayout[];
  /** The type size of every value. */
  numberSize: number;
  scale: {
    /** The type size of both of its ends. */
    size: number;
    /** The space that is part of a number after its last figure. */
    trailing: number;
  };
};

/** The free space between a bar and its number, and a name and zero. */
export const LABEL_GAP = 8;
/** How high a bar is. */
export const BAR_HEIGHT = 20;
/** The height of figures, as a share of their type size. */
export const FIGURE_HEIGHT = 0.72;

/** How far any figure reaches from its baseline, as shares of its size. */
const FIGURE_REACH = 0.8;
const FIGURE_DIP = 0.03;
/** What a browser may round up for every character of a number. */
const LETTER_SLACK = 1;

const PLOT = { left: 344, top: 146, bottom: 534, width: 400 };
/** The least width of the plot, whatever its numbers take. */
const LEAST_PLOT_WIDTH = 240;
const FIRST_ROW_Y = 184;
const ROW_PITCH = 72;
/** Where the numbers in the rail on the right end. */
const RAIL_X = 884;
/** The height a row has for its number, next to what stands over the bar. */
const NUMBER_ROOM = 26;
/** The height under the plot for the ends of the scale. */
const SCALE_ROOM = 15;
/** The least free space between the two ends of the scale. */
const SCALE_GAP = 16;

type MakeRowOptions = {
  centerY: number;
  barWidth: number;
  numberWidth: number;
  numChars: number;
  numberSize: number;
};

/** The places of one row, whose number has a box around its figures. */
function _makeRow({
  centerY,
  barWidth,
  numberWidth,
  numChars,
  numberSize,
}: Readonly<MakeRowOptions>): ChartRowLayout {
  // The baseline is as far below the middle of the bar.
  const level = (FIGURE_HEIGHT * numberSize) / 2;
  return {
    centerY,
    barWidth,
    number: {
      railX: RAIL_X - numberWidth,
      barX: PLOT.left + barWidth + LABEL_GAP,
      box: {
        width: numberWidth + numChars * LETTER_SLACK,
        above: FIGURE_REACH * numberSize - level,
        below: level + FIGURE_DIP * numberSize,
      },
    },
  };
}

/**
 * Places the bars, the rules and the numbers of a chart. All treatments and
 * frames share the result, so that only labels ever move.
 *
 * The widest number gets its room on the right first and the plot takes what
 * is left, so that the number of the longest bar never leaves the rail. Type
 * is only set smaller where it has no room.
 */
export function getChartLayoutFromInput({
  input,
  role,
}: Readonly<{ input: Input; role: ResolvedTypeStyle }>): ChartLayout {
  const { categories, axisMaximum, showValueLabels } = input;
  const shares = categories.map(({ value }) => {
    return showValueLabels ? getNumberSpanFromRole({ value, role }).width : 0;
  });
  const widest = Math.max(...shares);
  const mostWidth = RAIL_X - PLOT.left - LABEL_GAP - LEAST_PLOT_WIDTH;
  const numberSize = Math.min(
    role.fontSize,
    NUMBER_ROOM / FIGURE_HEIGHT,
    widest > 0 ? mostWidth / widest : role.fontSize,
  );
  const plotWidth = Math.min(
    PLOT.width,
    RAIL_X - PLOT.left - LABEL_GAP - widest * numberSize,
  );
  const [zero, maximum] = [0, axisMaximum].map((value) => {
    return getNumberSpanFromRole({ value, role });
  });
  const scaleSize = Math.min(
    role.fontSize,
    SCALE_ROOM / FIGURE_HEIGHT,
    (plotWidth - SCALE_GAP) / (zero.width + maximum.width),
  );
  return {
    plot: { ...PLOT, right: PLOT.left + plotWidth },
    rows: categories.map(prop("value")).map((value, index) => {
      return _makeRow({
        centerY: FIRST_ROW_Y + index * ROW_PITCH,
        barWidth: (value / axisMaximum) * plotWidth,
        numberWidth: shares[index] * numberSize,
        numChars: String(value).length,
        numberSize,
      });
    }),
    numberSize,
    scale: { size: scaleSize, trailing: maximum.trailing * scaleSize },
  };
}
