import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";

/** The frame the bars start to grow on. */
export const GROW_AT = 12;
/** The frame the race from Period 01 to Period 02 starts on. */
export const RACE_AT = 52;
/** How long the race takes at the theme's usual tempo. */
export const RACE_FRAMES = 64;
/** The least time a settled period stays on screen to be read. */
export const READING_HOLD = 12;
/** The share of its length a bar shows on the very frame it starts to grow. */
export const LAUNCH_SHARE = 0.04;

/** Type step of the heading. */
export const HEADING_SIZE = "29";
/** Type step of the bar names. */
export const BAR_LABEL_SIZE = "5xl";
/** Corner radius of a bar before the theme's corner style. */
export const BAR_CORNER = 6;

/** The one scale every bar is drawn on. */
export const PLOT = {
  /** Where 0 is. */
  left: 76,
  /** The length of a value of 1. */
  unitLength: 6,
  /** Upper end of the scale's lines. */
  top: 157,
  /** Lower end of the scale's lines. */
  bottom: 474,
} as const;
/** The values the scale names. */
export const SCALE_VALUES = [0, 25, 50, 75, 100] as const;
/** Baseline of the numbers under the scale. */
export const SCALE_BASELINE = 507;
/** The rows the ranks stand for. */
export const ROW = {
  /** Upper edge of a bar on the first rank. */
  top: 175,
  /** From one rank to the next. */
  pitch: 77,
  /** The height of a bar. */
  height: 43,
} as const;

/** The widest an outline or an end tick is drawn. */
export const WIDEST_LINE = 3;
/** The widest a leader is drawn, which has to fit between two thin stripes. */
export const WIDEST_LEADER = 2;
/** The widest line of a hatch, which still leaves the bar's color to see. */
export const WIDEST_HATCH = 2;

/** Bare ground between two bars, or between a leader and a bar beside it. */
export const SEAM = 2;
/** Bare ground where one leader passes under another. */
export const LEADER_GAP = 4;
/** Center of the mark that stands in front of a bar's origin. */
export const ORIGIN_GLYPH_X = 60;
/** Half the height and width of a bar's identifying mark. */
export const GLYPH_RADIUS = 6;

/** The fixed column of names and values. */
export const CALLOUT = {
  /** Where the leaders end. */
  left: 763,
  /** Center of the marks. */
  glyphX: 772,
  /** Where the names and the values start. */
  textX: 783,
  /** From the middle of a row up to the baseline of the name. */
  labelRise: 5,
  /** From the middle of a row down to the baseline of the value. */
  valueDrop: 24,
  /** Bare ground between two lines of type. */
  lineGap: 2,
  /** The width a large name may take before it is set smaller. */
  nameReach: 173,
  /** The width a large value may take before it is set smaller. */
  valueReach: 139,
  /** The height a name may take before it is set smaller. */
  nameRise: 36,
  /** The room a name has to fit in, in the theme's own type. */
  nameHint: {
    width: 113,
    classicReference: { fontId: "arial", fontSize: 23 },
  },
  /** The room a value has to fit in, in the theme's own type. */
  valueHint: { width: 140, bounds: STOCK_TEXT_CANVAS },
} as const;
