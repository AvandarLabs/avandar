import { getBoundsFromEdges } from "../../textMetrics/getBoundsFromEdges";
import { getTextBoundsFromRun } from "../../textMetrics/getTextBoundsFromRun";
import { getUnionFromBounds } from "../../textMetrics/getUnionFromBounds";
import { cacheByOwnerAndContent } from "../caching/cacheByOwnerAndContent/cacheByOwnerAndContent";
import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import type { TextBounds } from "../../textMetrics/textMetrics.types";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  SingleLineTextSlot,
  WrappedTextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "./FitText/wrapTextToLines";

/** Fixed viewBox shared by the stock preset producers and drawing. */
export const STOCK_TEXT_CANVAS = {
  /** Left edge of the viewBox. */
  x: 0,
  /** Top edge of the viewBox. */
  y: 0,
  /** Width of the viewBox in canvas pixels. */
  width: 960,
  /** Height of the viewBox in canvas pixels. */
  height: 600,
} as const;
/** Declares normalized fixed-size labels for stock preset consumers. */
export function getStockLabelSlot(
  theme: ResolvedVideoTheme,
  item: string,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  x: number,
  y: number,
  width: number,
  fontSize: FitTextSize,
  maxLines: number,
): WrappedTextSlot {
  return {
    item,
    slotId: fieldPath.join("."),
    fieldPath,
    tokenPath: "text.graphic.data",
    text,
    role: theme.semantic.text.graphic.data,
    x,
    y,
    width,
    fontSize,
    maxLines,
    normalizeWhitespace: true,
    breakLongWords: true,
    availableBounds: STOCK_TEXT_CANVAS,
  };
}
/** Declares raw SVG attributes, including explicit inherited family policy. */
export function getStockRawSlot(
  theme: ResolvedVideoTheme,
  options: Omit<
    SingleLineTextSlot,
    "role" | "fontSize" | "policy" | "tokenPath" | "classicValidation"
  > &
    Readonly<{
      roleName?: "body" | "data" | "question";
      inheritedFamily?: boolean;
      nativeAttributes?: boolean;
    }>,
): SingleLineTextSlot {
  const {
    roleName = "data",
    inheritedFamily = false,
    nativeAttributes = false,
    ...slot
  } = options;
  const selected = theme.semantic.text.graphic[roleName];
  const body = theme.semantic.text.graphic.body;
  const family = inheritedFamily ? body : selected;
  const role =
    inheritedFamily || nativeAttributes
      ? {
          ...selected,
          fontId: family.fontId,
          fontFamily: family.fontFamily,
          fontStyle: undefined,
          letterSpacing: undefined,
          textTransform: undefined,
          fontVariantNumeric: undefined,
          strokeWidth: undefined,
          alpha: 1,
        }
      : selected;
  return {
    ...slot,
    role,
    fontSize: role.fontSize,
    policy: "single-line",
    tokenPath: `text.graphic.${roleName}`,
    classicValidation: { policy: "unbounded" },
    availableBounds: slot.availableBounds ?? STOCK_TEXT_CANVAS,
  };
}
function _getPaint(slot: TextSlot): TextBounds | undefined {
  const measured = getStockTextLayoutFromSlot({
    ...slot,
    availableBounds: undefined,
    unsupportedGeometry: undefined,
    unsupportedNeighbors: undefined,
  });
  if (!measured.ok || measured.value.profile === "classic") {
    return undefined;
  }
  const layout = measured.value.layout;
  const baseline = layout.lines[0]?.baseline ?? 0;
  const stroke = (slot.role.strokeWidth ?? 0) / 2;
  return (
    getUnionFromBounds(
      layout.lines
        .filter((line) => {
          return line.run.graphemes.length > 0;
        })
        .map((line) => {
          const bounds = getTextBoundsFromRun({
            run: line.run,
            anchor: slot.anchor ?? "start",
            baseline: slot.y + line.baseline - baseline,
          });
          return getBoundsFromEdges({
            xMin: slot.x + bounds.xMin - stroke,
            xMax: slot.x + bounds.xMax + stroke,
            yMin: bounds.yMin - stroke,
            yMax: bounds.yMax + stroke,
            round: true,
          });
        }),
    ) ?? undefined
  );
}

/** Graphics ask for the ink of the same labels on every frame. */
const getPaintedBounds = cacheByOwnerAndContent(
  (role: ResolvedTypeStyle, unstyled: Omit<TextSlot, "role">) => {
    const slot = { ...unstyled, role } as TextSlot;
    const texts = [slot.text, ...(slot.envelopeTexts ?? [])];
    return (
      getUnionFromBounds(
        texts.flatMap((text) => {
          const paint = _getPaint({
            ...slot,
            text,
            envelopeTexts: undefined,
          });
          return paint ? [paint] : [];
        }),
      ) ?? undefined
    );
  },
);

/**
 * Returns the union of anchored ink bounds across current and envelope texts.
 * These bounds support geometry such as rounded box insets.
 */
export function getStockTextPaint({
  role,
  ...slot
}: TextSlot): TextBounds | undefined {
  return getPaintedBounds(role, slot);
}
