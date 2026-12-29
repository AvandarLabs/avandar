import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import {
  getSingleLineSlotFromHint,
  getWrappedSlotFromHint,
} from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SESSION_GEOMETRY, SESSION_LABEL } from "./sessionGeometry.constants";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextLayout,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

type TotalOptions = {
  value: number | string;
  caption: string;
  x: number;
  baseline: number;
  /** Space the value takes before its caption, unless it needs more. */
  valueRoom: number;
  /** Where the caption's space ends. */
  right: number;
  copyField: "unit" | "people";
};

type TotalLayout = {
  fontSize: number;
  captionSlot: WrappedTextSlot;
};

type SizedTotal = {
  total: TotalOptions;
  fontSize: number;
  role: ResolvedTypeStyle;
};

/** Least space between a value and its caption. */
const CAPTION_GAP = 10;
const MAX_CAPTION_WIDTH = 320;
/** Conservative descent for the Classic and fallback glyphs in a caption. */
const CAPTION_DESCENT = SESSION_LABEL.fontSize * 0.3;
const MIN_LINE_HEIGHT = 1.3;
/**
 * Height of the tallest digit as a share of its font size, by Classic font.
 * Courier New's is its bold digit, which is taller than its regular one.
 */
const CLASSIC_DIGIT_HEIGHTS: Partial<Record<string, number>> = {
  arial: 0.719,
  courier: 0.648,
};

const { usedPanel, wallStray } = SESSION_GEOMETRY;
const SLOT = {
  item: "vaccination-session-balance",
  tokenPath: "text.graphic.data",
};

/** How far a measured value's ink rises above its baseline. */
function _getInkHeight(measured: StockTextLayout): number {
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Classic text has no measured ink, only the known height of its digits. */
  if (measured.profile === "classic" || !measured.layout.inkBounds) {
    const { role, fontSize } = measured.slot;
    return (CLASSIC_DIGIT_HEIGHTS[role.fontId] ?? 1) * fontSize;
  }
  const { lines, inkBounds } = measured.layout;
  return (lines[0]?.baseline ?? 0) - inkBounds.yMin;
}

/** Width and ink height of a value, or `undefined` when it cannot be drawn. */
function _getValueSize({
  total: { value, x, baseline },
  fontSize,
  role,
}: Readonly<SizedTotal>): { width: number; inkHeight: number } | undefined {
  const measured = getStockTextLayoutFromSlot(
    getSingleLineSlotFromHint({
      ...SLOT,
      // Match the native attributes painted by SessionTotalValue.
      role: {
        ...role,
        letterSpacing: undefined,
        textTransform: undefined,
        fontVariantNumeric: undefined,
        fontStyle: undefined,
        strokeWidth: undefined,
        alpha: 1,
      },
      text: String(value),
      fontSize,
      x,
      y: baseline,
      hint: { bounds: STOCK_TEXT_CANVAS },
    }),
  );
  return measured.ok
    ? { width: measured.value.width, inkHeight: _getInkHeight(measured.value) }
    : undefined;
}

/** The caption slot, constrained by the canvas and the panel's outline. */
function _getCaptionSlot({
  total,
  captionX,
  panelEdge,
  role,
}: Readonly<{
  total: TotalOptions;
  captionX: number;
  panelEdge: number;
  role: ResolvedTypeStyle;
}>): WrappedTextSlot {
  const wrapped = getWrappedSlotFromHint({
    ...SLOT,
    ...SESSION_LABEL,
    role,
    text: total.caption,
    x: captionX,
    y: total.baseline,
    width: Math.min(MAX_CAPTION_WIDTH, total.right - captionX),
    hint: {
      slotId: `copy.${total.copyField}`,
      fieldPath: ["copy", total.copyField],
      bounds: {
        x: captionX - CAPTION_GAP / 2,
        y: panelEdge,
        width: total.right - captionX + CAPTION_GAP / 2,
        height: STOCK_TEXT_CANVAS.height - panelEdge,
      },
    },
  });
  // Classic checks line-box height. The first baseline is already set, so
  // charge only the advances after it and reserve room for the last descent.
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Curated text uses measured ink rather than a Classic line-box budget. */
  if (VIDEO_FONT_REGISTRY[role.fontId].source === "curated") {
    return wrapped;
  }
  return {
    ...wrapped,
    height:
      STOCK_TEXT_CANVAS.height -
      total.baseline -
      CAPTION_DESCENT +
      (role.lineHeight ?? MIN_LINE_HEIGHT) * wrapped.fontSize,
  };
}

/** One total at one size, and whether its value and caption both fit. */
function _getLayoutAtSize({
  panelMargin,
  captionRole,
  ...sized
}: Readonly<
  SizedTotal & {
    panelMargin: number;
    captionRole: ResolvedTypeStyle;
  }
>): TotalLayout & { fits: boolean } {
  const { total, fontSize } = sized;
  const valueSize = _getValueSize(sized);
  const captionX =
    total.x + Math.max(total.valueRoom, (valueSize?.width ?? 0) + CAPTION_GAP);
  const panelEdge = usedPanel.bottom + panelMargin;
  const captionSlot = _getCaptionSlot({
    total,
    captionX,
    panelEdge,
    role: captionRole,
  });
  return {
    fontSize,
    captionSlot,
    fits:
      valueSize !== undefined &&
      (total.baseline - valueSize.inkHeight > panelEdge ||
        total.x + valueSize.width < usedPanel.left - panelMargin) &&
      getStockTextLayoutFromSlot(captionSlot).ok,
  };
}

/** Whole-pixel baseline spacing that fits even a fully wrapped caption. */
function _getCompactLineHeight(baseline: number): number {
  const depth = STOCK_TEXT_CANVAS.height - baseline - CAPTION_DESCENT;
  return (
    Math.floor(depth / (SESSION_LABEL.maxLines - 1)) / SESSION_LABEL.fontSize
  );
}

/**
 * Finds the largest figure that leaves its caption room to wrap within the
 * totals row. If the caption needs tighter leading even at the widest wrap,
 * limit its leading to what the row can hold.
 */
export function useTotalLayout(total: Readonly<TotalOptions>): TotalLayout {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const themeSize = GraphicThemeHooks.useGraphicFontSize("28");
  const role = tokens.text.graphic.data;
  const panelMargin =
    scales.stroke(tokens.stroke.hairline) / 2 +
    (tokens.sketch.box.roughness === 0 ? 0 : wallStray);
  const lineHeight = Math.max(
    MIN_LINE_HEIGHT,
    role.lineHeight ?? MIN_LINE_HEIGHT,
  );
  const compactLineHeight = _getCompactLineHeight(total.baseline);
  const getLayout = ({
    fontSize,
    leading,
  }: Readonly<{ fontSize: number; leading: number }>) => {
    return _getLayoutAtSize({
      total,
      fontSize,
      role,
      captionRole: { ...role, lineHeight: leading },
      panelMargin,
    });
  };

  let compactLayout: TotalLayout | undefined;
  for (let fontSize = themeSize; fontSize > 0; fontSize -= 1) {
    const layout = getLayout({ fontSize, leading: lineHeight });
    if (layout.fits) {
      return layout;
    }
    if (!compactLayout && lineHeight > compactLineHeight) {
      const compact = getLayout({ fontSize, leading: compactLineHeight });
      if (compact.fits) {
        compactLayout = compact;
      }
    }
  }
  // Keep the authored slot identity on unsupported text so preflight and
  // drawing can report the original font or glyph issue.
  return (
    compactLayout ?? getLayout({ fontSize: themeSize, leading: lineHeight })
  );
}
