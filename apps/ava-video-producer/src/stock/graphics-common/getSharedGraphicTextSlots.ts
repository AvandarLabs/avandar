import { getTextRunFromText } from "../../textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { getStrokeInsetFromPaint } from "../textFit/getStrokeInsetFromPaint/getStrokeInsetFromPaint";
import { getEffectiveStockTextStyle } from "./getEffectiveStockTextStyle";
import { GRAPHIC_HEIGHT, GRAPHIC_WIDTH } from "./graphicCanvas.constants";
import type { ResolvedVideoTheme } from "../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlotIdentity,
} from "../contracts/stockTextLayout/stockTextLayout.types";

type SharedOptions = Readonly<{
  theme: ResolvedVideoTheme;
  text: string;
  identity?: TextSlotIdentity;
}>;
type PositionedOptions = SharedOptions &
  Readonly<{
    x?: number;
    y?: number;
    availableBounds?: StockTextRectangle;
  }>;

function _getSlot(
  options: SharedOptions,
  roleName: "pill" | "eyebrow" | "caption",
) {
  const { theme } = options;
  return {
    item: "graphic",
    slotId: roleName,
    fieldPath: [],
    tokenPath: `text.graphic.${roleName}`,
    ...options.identity,
    text: options.text,
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic[roleName],
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
    }),
    policy: "single-line" as const,
    classicValidation: { policy: "unbounded" as const },
  };
}

/** Resolves an eyebrow's authored baseline for drawing and slot producers. */
export function getEyebrowTextPosition({
  origin,
  x,
  y,
}: Readonly<{
  origin: ResolvedVideoTheme["semantic"]["layout"]["graphic"]["eyebrowOrigin"];
  x?: number;
  y?: number;
}>): { x: number; y: number } {
  return { x: x ?? origin.x ?? 0, y: y ?? origin.y ?? 0 };
}

/** Declares an eyebrow against caller geometry, for example beside a pill. */
export function getEyebrowTextSlot(
  options: PositionedOptions,
): SingleLineTextSlot {
  const bounds = options.availableBounds ?? {
    x: 0,
    y: 0,
    width: GRAPHIC_WIDTH,
    height: GRAPHIC_HEIGHT,
  };
  return {
    ..._getSlot(options, "eyebrow"),
    ...getEyebrowTextPosition({
      ...options,
      origin: options.theme.semantic.layout.graphic.eyebrowOrigin,
    }),
    anchor: "start",
    width: bounds.width,
    height: bounds.height,
    availableBounds: bounds,
  };
}

/** Resolves the shared caption's authored baseline without renderer state. */
export function getCaptionTextPosition({
  baseline,
  x = GRAPHIC_WIDTH / 2,
}: Readonly<{
  baseline: number;
  x?: number;
}>): { x: number; y: number } {
  return { x, y: GRAPHIC_HEIGHT - baseline };
}

/** Declares a one-line graphic caption with actual canvas or caller bounds. */
export function getCaptionTextSlot(
  options: Omit<PositionedOptions, "y"> &
    Readonly<{
      anchor?: "start" | "middle" | "end";
    }>,
): SingleLineTextSlot {
  const bounds = options.availableBounds ?? {
    x: 0,
    y: 0,
    width: GRAPHIC_WIDTH,
    height: GRAPHIC_HEIGHT,
  };
  return {
    ..._getSlot(options, "caption"),
    ...getCaptionTextPosition({
      ...options,
      baseline: options.theme.semantic.layout.graphic.captionBaseline,
    }),
    anchor: options.anchor ?? "middle",
    width: bounds.width,
    height: bounds.height,
    availableBounds: bounds,
  };
}

type PillSlotOptions = {
  x: number;
  y: number;
  width: number;
  color: string;
  alignment?: "cap" | "ink";
};

/**
 * Declares pill text inside its rectangle's default one-pixel SVG outline.
 * `color` is the colour the pill strokes in. The outline takes room only when
 * it paints, so a colour or opacity with alpha 0 leaves the whole rectangle to
 * the text. Generic capitals center by cap height. Explicit ink alignment
 * centers the transformed run, including fallback symbols and descenders.
 * Empty/space runs use cap alignment. Classic keeps the frozen component
 * textBaseline.
 */
export function getPillTextSlot(
  options: SharedOptions & Readonly<PillSlotOptions>,
): SingleLineTextSlot {
  const { theme, x, y, width, color } = options;
  const slot = _getSlot(options, "pill");
  const pill = theme.components.Pill;
  const inset = getStrokeInsetFromPaint({
    inset: 0.5,
    opacity: pill.strokeAlpha,
    color,
  });
  return {
    ...slot,
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-pill"
      : undefined,
    x: x + width / 2,
    y:
      y +
      _getPillBaseline({ slot, pill, alignment: options.alignment ?? "cap" }),
    anchor: "middle",
    width: width - inset * 2,
    height: pill.height - inset * 2,
    availableBounds: {
      x: x + inset,
      y: y + inset,
      width: width - inset * 2,
      height: pill.height - inset * 2,
    },
  };
}

function _getPillBaseline({
  slot,
  pill,
  alignment,
}: Readonly<{
  slot: ReturnType<typeof _getSlot>;
  pill: ResolvedVideoTheme["components"]["Pill"];
  alignment: "cap" | "ink";
}>): number {
  const style = getTextStyleFromTypeStyle({
    role: slot.role,
    sizePx: slot.fontSize,
    defaultLineHeight: 1.3,
  });
  if (!style.ok || style.value.profile === "classic") {
    return pill.textBaseline;
  }
  const run = getTextRunFromText({ text: slot.text, style: style.value });
  const ink = run.ok ? run.value.inkBounds : undefined;
  const offset =
    alignment === "ink" && ink
      ? -(ink.yMin + ink.yMax) / 2
      : (style.value.font.capHeight * slot.fontSize) /
        style.value.font.unitsPerEm /
        2;
  return pill.height / 2 + offset;
}
