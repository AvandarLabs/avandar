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
/** Extra units the grown pitch keeps between a band and neighbour ink. */
const BAND_SEPARATION = 6;
/** Smallest gap a shrunken pitch still keeps from neighbour ink. */
const MIN_BAND_SEPARATION = 2;
/** Authored pitch short rows keep before wrapping asks for more. */
const MIN_PITCH = 100;
/** Authored first value baseline the layout keeps while it fits. */
const FIRST_VALUE_BASELINE = 265;
/** Footer baseline in its own slot below the panels. */
const FOOTER_BASELINE = 578;
/** Units the lowest band edge keeps inside the panel bottom. */
const BAND_PANEL_PAD = 6;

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

function _getPlacement({
  heights,
  topLimit,
  textBottomLimit,
}: Readonly<{
  heights: readonly number[];
  topLimit: number;
  textBottomLimit: number;
}>): Readonly<{ pitch: number; top: number; clearance: number }> {
  const tallest = heights.reduce((a, b) => {return Math.max(a, b)}, 0);
  const lastHeight = heights[heights.length - 1] ?? 0;
  const gaps = Math.max(0, heights.length - 1);
  const firstTextTop =
    FIRST_VALUE_BASELINE - CONTRAST_VALUE_TEXT.fontSize * ASCENT_SHARE;
  const desiredPitch = Math.max(
    MIN_PITCH,
    tallest + BAND_CLEARANCE + BAND_SEPARATION,
  );
  const fits =
    topLimit + gaps * desiredPitch + lastHeight <= textBottomLimit;
  const pitch = fits
    ? desiredPitch
    : Math.max(
        tallest,
        (textBottomLimit - topLimit - lastHeight) / Math.max(1, gaps),
      );
  const top = fits
    ? Math.max(
        topLimit,
        Math.min(firstTextTop, textBottomLimit - (gaps * pitch + lastHeight)),
      )
    : topLimit;
  const clearance =
    gaps > 0
      ? Math.min(
          BAND_CLEARANCE,
          Math.max(0, pitch - tallest - MIN_BAND_SEPARATION),
        )
      : BAND_CLEARANCE;
  return { pitch, top, clearance };
}

function _getRowLayouts({
  heights,
  top,
  pitch,
  clearance,
}: Readonly<{
  heights: readonly number[];
  top: number;
  pitch: number;
  clearance: number;
}>): ContrastRowLayout[] {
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
      valueBaseline,
      labelBaseline: valueBaseline + LABEL_BASELINE_OFFSET,
    };
  });
}

function _getFooterSlot({
  footerLines,
  lineHeight,
}: Readonly<{ footerLines: number; lineHeight: number }>) {
  return {
    baseline: FOOTER_BASELINE,
    top: FOOTER_BASELINE - CONTRAST_FOOTER_TEXT.fontSize * ASCENT_SHARE,
    bottom: _getBlockBottom({
      baseline: FOOTER_BASELINE,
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
 * height. The band keeps 12 units from its own row's ink whenever the
 * panel can hold it, and `clearance` reports the smaller achieved value
 * when it cannot. Rows never overlap.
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
    topLimit: headingBottom + BAND_CLEARANCE + BAND_SEPARATION,
    textBottomLimit: bandBottomLimit - BAND_CLEARANCE,
  });
  return {
    rows: _getRowLayouts({ heights, ...placement }),
    footer: _getFooterSlot({ footerLines, lineHeight }),
    clearance: placement.clearance,
  };
}
