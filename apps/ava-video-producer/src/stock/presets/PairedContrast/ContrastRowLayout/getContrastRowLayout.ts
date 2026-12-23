import {
  ALTERNATIVE_HEADING_BASELINE,
  getAlternativePanel,
} from "../getAlternativePanel";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";

/**
 * The fixed size, width, and line budget of one fitted text slot, read
 * by the component that draws the slot and by the line measurement that
 * reserves its height, so both sides wrap the text the same way.
 */
export type ContrastTextSpec = Readonly<{
  /** Fixed pixel size the slot draws at on the shared canvas. */
  fontSize: FitTextSize;
  /** Slot width in canvas units. */
  width: number;
  /** Most lines the slot may wrap to before its fit check fails. */
  maxLines: number;
}>;

/** Criterion value slot shared by the row labels and line measurement. */
export const CONTRAST_VALUE_TEXT: ContrastTextSpec = {
  fontSize: 18,
  width: 288,
  maxLines: 4,
};

/** Centre criterion label slot shared by the rows and line measurement. */
export const CONTRAST_LABEL_TEXT: ContrastTextSpec = {
  fontSize: 14,
  width: 144,
  maxLines: 4,
};

/** Alternative heading slot shared by the panels and line measurement. */
export const CONTRAST_HEADING_TEXT: ContrastTextSpec = {
  fontSize: 20,
  width: 312,
  maxLines: 3,
};

/** Footer caption slot shared by the heading and line measurement. */
export const CONTRAST_FOOTER_TEXT: ContrastTextSpec = {
  fontSize: 16,
  width: 840,
  maxLines: 2,
};

/** Fitted line counts of one criterion row's three text slots. */
export type ContrastRowLineCounts = Readonly<{
  label: number;
  left: number;
  right: number;
}>;

/** Vertical geometry of one criterion row and its focus band. */
export type ContrastRowLayout = Readonly<{
  textTop: number;
  textBottom: number;
  bandTop: number;
  bandBottom: number;
  bracketTop: number;
  bracketBottom: number;
  valueBaseline: number;
  labelBaseline: number;
}>;

/** Every row layout plus the footer slot and the achieved clearance. */
export type ContrastLayout = Readonly<{
  rows: ContrastRowLayout[];
  footer: Readonly<{ baseline: number; top: number; bottom: number }>;
  clearance: number;
}>;

/** Ink allowance above a first baseline, as a share of the font size. */
const ASCENT_SHARE = 1;
/** Ink allowance below a last baseline, as a share of the font size. */
const DESCENT_SHARE = 0.35;
/** The centre label baseline sits this far below the value baseline. */
const LABEL_BASELINE_OFFSET = 6;
/** Clear units the band keeps from its own row's ink, top and bottom. */
const BAND_CLEARANCE = 12;
/**
 * Desired units between a band edge and neighbour ink: room for the
 * full bracket pad, both painted stroke halves, and a safety margin.
 */
const BAND_SEPARATION = 8.5;
/** Smallest gap a shrunken pitch keeps between band and bracket paint. */
const MIN_BAND_SEPARATION = 2.5;
/** Most units a pair bracket keeps outside its row ink. */
const MAX_BRACKET_PAD = 6;
/** Painted stroke halves plus safety a bracket pad must leave spare. */
const BRACKET_PAINT_GAP = 2.5;
/** Authored pitch short rows keep before wrapping asks for more. */
const MIN_PITCH = 100;
/** Authored first value baseline the layout keeps while it fits. */
const FIRST_VALUE_BASELINE = 265;
/** Footer baseline in its own slot below the panels. */
const FOOTER_BASELINE = 578;
/** Raised footer baseline so a two-line caption stays on the canvas. */
const TWO_LINE_FOOTER_BASELINE = 572;
/** Units the lowest band edge keeps inside the panel bottom. */
const BAND_PANEL_PAD = 4;

function _getBlockBottom({
  baseline,
  lines,
  fontSize,
  lineHeight,
}: Readonly<{
  baseline: number;
  lines: number;
  fontSize: number;
  lineHeight: number;
}>): number {
  const count = Math.max(1, lines);
  const steps = (count - 1) * fontSize * lineHeight;
  return baseline + steps + fontSize * DESCENT_SHARE;
}

function _getRowHeight({
  counts,
  lineHeight,
}: Readonly<{
  counts: Readonly<ContrastRowLineCounts>;
  lineHeight: number;
}>): number {
  const valueLines = Math.max(1, counts.left, counts.right);
  const labelLines = Math.max(1, counts.label);
  const valueFont = CONTRAST_VALUE_TEXT.fontSize;
  const labelFont = CONTRAST_LABEL_TEXT.fontSize;
  const valueBottom =
    (valueLines - 1) * valueFont * lineHeight + valueFont * DESCENT_SHARE;
  const labelBottom =
    LABEL_BASELINE_OFFSET +
    (labelLines - 1) * labelFont * lineHeight +
    labelFont * DESCENT_SHARE;
  return valueFont * ASCENT_SHARE + Math.max(valueBottom, labelBottom);
}

type PlacementInput = Readonly<{
  heights: readonly number[];
  headingBottom: number;
  bandBottomLimit: number;
}>;

function _getPlacement(input: PlacementInput): Placement {
  const { heights, headingBottom, bandBottomLimit } = input;
  const tallest = heights.reduce((a, b) => {return Math.max(a, b)}, 0);
  const lastHeight = heights[heights.length - 1] ?? 0;
  const gaps = Math.max(0, heights.length - 1);
  const firstTextTop =
    FIRST_VALUE_BASELINE - CONTRAST_VALUE_TEXT.fontSize * ASCENT_SHARE;
  const pitchAt = (separation: number, clearance: number) => {
    return Math.max(MIN_PITCH, tallest + clearance + separation);
  };
  const bottomAt = (separation: number, clearance: number) => {
    const span = gaps * pitchAt(separation, clearance) + lastHeight;
    return headingBottom + separation + 2 * clearance + span;
  };
  if (bottomAt(BAND_SEPARATION, BAND_CLEARANCE) <= bandBottomLimit) {
    const pitch = pitchAt(BAND_SEPARATION, BAND_CLEARANCE);
    const topLimit = headingBottom + BAND_CLEARANCE + BAND_SEPARATION;
    const latestTop =
      bandBottomLimit - BAND_CLEARANCE - (gaps * pitch + lastHeight);
    return {
      pitch,
      top: Math.max(topLimit, Math.min(firstTextTop, latestTop)),
      clearance: BAND_CLEARANCE,
      separation: pitch - tallest - BAND_CLEARANCE,
    };
  }
  return _getCompactPlacement({
    tallest,
    lastHeight,
    gaps,
    headingBottom,
    bandBottomLimit,
    pitchAt,
    bottomAt,
  });
}

type Placement = Readonly<{
  pitch: number;
  top: number;
  clearance: number;
  separation: number;
}>;

type GetCompactPlacementOptions = {
  tallest: number;
  lastHeight: number;
  gaps: number;
  headingBottom: number;
  bandBottomLimit: number;
  pitchAt: (separation: number, clearance: number) => number;
  bottomAt: (separation: number, clearance: number) => number;
};

function _getCompactPlacement(
  input: Readonly<GetCompactPlacementOptions>,
): Placement {
  const { tallest, lastHeight, gaps, pitchAt, bottomAt } = input;
  const { headingBottom, bandBottomLimit } = input;
  // Spend the gap to neighbouring ink before the band clearance itself.
  const solvedSeparation =
    (bandBottomLimit -
      headingBottom -
      2 * BAND_CLEARANCE -
      gaps * (tallest + BAND_CLEARANCE) -
      lastHeight) /
    (gaps + 1);
  const separation = Math.min(
    Math.max(solvedSeparation, MIN_BAND_SEPARATION),
    BAND_SEPARATION,
  );
  if (bottomAt(separation, BAND_CLEARANCE) <= bandBottomLimit + 1e-9) {
    const pitch = pitchAt(separation, BAND_CLEARANCE);
    return {
      pitch,
      top: headingBottom + BAND_CLEARANCE + separation,
      clearance: BAND_CLEARANCE,
      separation: pitch - tallest - BAND_CLEARANCE,
    };
  }
  const solvedClearance =
    (bandBottomLimit -
      headingBottom -
      MIN_BAND_SEPARATION * (gaps + 1) -
      gaps * tallest -
      lastHeight) /
    (gaps + 2);
  const clearance = Math.min(
    BAND_CLEARANCE,
    Math.max(0, solvedClearance),
  );
  const pitch = pitchAt(MIN_BAND_SEPARATION, clearance);
  return {
    pitch,
    top: headingBottom + clearance + MIN_BAND_SEPARATION,
    clearance,
    separation: pitch - tallest - clearance,
  };
}

function _getBracketPad({
  separation,
  clearance,
}: Readonly<{ separation: number; clearance: number }>): number {
  const byBand = separation - BRACKET_PAINT_GAP;
  const byPair = (clearance + separation - BRACKET_PAINT_GAP) / 2;
  return Math.min(MAX_BRACKET_PAD, Math.max(0, Math.min(byBand, byPair)));
}

type GetRowLayoutsOptions = {
  heights: readonly number[];
  top: number;
  pitch: number;
  clearance: number;
  bracketPad: number;
};

function _getRowLayouts({
  heights,
  top,
  pitch,
  clearance,
  bracketPad,
}: Readonly<GetRowLayoutsOptions>): ContrastRowLayout[] {
  return heights.map((height, index) => {
    const textTop = top + index * pitch;
    const textBottom = textTop + height;
    const valueBaseline =
      textTop + CONTRAST_VALUE_TEXT.fontSize * ASCENT_SHARE;
    return {
      textTop,
      textBottom,
      bandTop: textTop - clearance,
      bandBottom: textBottom + clearance,
      bracketTop: textTop - bracketPad,
      bracketBottom: textBottom + bracketPad,
      valueBaseline,
      labelBaseline: valueBaseline + LABEL_BASELINE_OFFSET,
    };
  });
}

function _getFooterSlot({
  footerLines,
  lineHeight,
}: Readonly<{ footerLines: number; lineHeight: number }>) {
  const baseline =
    footerLines >= 2 ? TWO_LINE_FOOTER_BASELINE : FOOTER_BASELINE;
  return {
    baseline,
    top: baseline - CONTRAST_FOOTER_TEXT.fontSize * ASCENT_SHARE,
    bottom: _getBlockBottom({
      baseline,
      lines: footerLines,
      fontSize: CONTRAST_FOOTER_TEXT.fontSize,
      lineHeight,
    }),
  };
}

/**
 * Places every criterion row between the panel heading ink and the panel
 * bottom from the fitted line counts, so ContrastRow, its brackets, the
 * focus band, and the footer all read one geometry. Short rows keep the
 * authored pitch; wrapped rows grow one shared pitch into the free panel
 * height, spending the gap to neighbouring ink (down to a 2.5-unit
 * floor) before the band clearance itself. Each row also carries the
 * bracket box the achieved gap can hold, so bracket paint stays clear
 * of the band and of neighbouring brackets. `clearance` reports the achieved
 * value, which is 12 unless the heading and rows together are taller
 * than the panel can hold at that clearance. Rows never overlap.
 */
export function getContrastRowLayout({
  rows,
  headingLines,
  footerLines,
  lineHeight,
}: Readonly<{
  rows: readonly ContrastRowLineCounts[];
  headingLines: number;
  footerLines: number;
  lineHeight: number;
}>): ContrastLayout {
  const heights = rows.map((counts) => {
    return _getRowHeight({ counts, lineHeight });
  });
  const panel = getAlternativePanel(0, 0);
  const bandBottomLimit = panel.y + panel.height - BAND_PANEL_PAD;
  const headingBottom = _getBlockBottom({
    baseline: ALTERNATIVE_HEADING_BASELINE,
    lines: headingLines,
    fontSize: CONTRAST_HEADING_TEXT.fontSize,
    lineHeight,
  });
  const placement = _getPlacement({
    heights,
    headingBottom,
    bandBottomLimit,
  });
  return {
    rows: _getRowLayouts({
      heights,
      top: placement.top,
      pitch: placement.pitch,
      clearance: placement.clearance,
      bracketPad: _getBracketPad(placement),
    }),
    footer: _getFooterSlot({ footerLines, lineHeight }),
    clearance: placement.clearance,
  };
}
