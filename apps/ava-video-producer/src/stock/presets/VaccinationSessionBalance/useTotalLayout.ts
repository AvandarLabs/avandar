import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import {
  getSingleLineSlotFromHint,
  getWrappedSlotFromHint,
} from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SESSION_GEOMETRY, SESSION_LABEL } from "./sessionGeometry.constants";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

type TotalOptions = {
  value: number | string;
  caption: string;
  x: number;
  baseline: number;
  /** Space the value takes before its caption, unless it needs more. */
  valueRoom: number;
  /** Where the caption's space ends. */
  right: number;
};

type TotalLayout = {
  fontSize: number;
  captionX: number;
  captionWidth: number;
};

type SizedTotal = {
  total: TotalOptions;
  fontSize: number;
  role: ResolvedTypeStyle;
};

/** Least space between a value and its caption. */
const CAPTION_GAP = 10;
const MAX_CAPTION_WIDTH = 320;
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
      // The value is painted without these three, whatever the role says.
      role: {
        ...role,
        letterSpacing: undefined,
        textTransform: undefined,
        fontVariantNumeric: undefined,
      },
      text: String(value),
      fontSize,
      x,
      y: baseline,
    }),
  );
  return measured.ok
    ? { width: measured.value.width, inkHeight: _getInkHeight(measured.value) }
    : undefined;
}

/** One total at one size, and whether its value and caption both fit. */
function _getLayoutAtSize({
  panelMargin,
  ...sized
}: Readonly<SizedTotal & { panelMargin: number }>): TotalLayout & {
  fits: boolean;
} {
  const { total, fontSize, role } = sized;
  const valueSize = _getValueSize(sized);
  const captionX =
    total.x + Math.max(total.valueRoom, (valueSize?.width ?? 0) + CAPTION_GAP);
  const captionWidth = Math.min(MAX_CAPTION_WIDTH, total.right - captionX);
  const measuredCaption = getStockTextLayoutFromSlot(
    getWrappedSlotFromHint({
      ...SLOT,
      ...SESSION_LABEL,
      role,
      text: total.caption,
      x: captionX,
      y: total.baseline,
      width: captionWidth,
    }),
  );
  return {
    fontSize,
    captionX,
    captionWidth,
    fits:
      valueSize !== undefined &&
      measuredCaption.ok &&
      (total.baseline - valueSize.inkHeight > usedPanel.bottom + panelMargin ||
        total.x + valueSize.width < usedPanel.left - panelMargin),
  };
}

/**
 * The size of a total and the place of its caption, for `SessionTotal`.
 *
 * The value takes the theme's size, and shrinks a pixel at a time only while
 * its digits would touch the used panel or its caption would not fit beside
 * it. Text that fits at no size keeps the theme's, and is reported when it
 * is drawn.
 */
export function useTotalLayout(total: Readonly<TotalOptions>): TotalLayout {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const themeSize = GraphicThemeHooks.useGraphicFontSize("28");
  const panelMargin =
    scales.stroke(tokens.stroke.hairline) / 2 +
    (tokens.sketch.box.roughness === 0 ? 0 : wallStray);
  const getLayout = (fontSize: number) => {
    return _getLayoutAtSize({
      total,
      fontSize,
      role: tokens.text.graphic.data,
      panelMargin,
    });
  };
  const fittingSize = Array.from(
    { length: Math.ceil(themeSize) },
    (_, index) => {
      return themeSize - index;
    },
  ).find((fontSize) => {
    return getLayout(fontSize).fits;
  });
  return getLayout(fittingSize ?? themeSize);
}
