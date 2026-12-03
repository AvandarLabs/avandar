import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { TextFitHint } from "../../textFit/textFit.types";

/** Stock preset identity for the collector. */
export const CARGO_ITEM = "aid-cargo-mode-handoff";

/** A wrapped label that may use the whole canvas. */
export function getCargoLabelFit(
  slotId: string,
  fieldPath: ReadonlyArray<string | number>,
): TextFitHint {
  return { slotId, fieldPath, bounds: STOCK_TEXT_CANVAS };
}

/** The box a parcel's ordinal sits in, in the parcel's own coordinates. */
export function getCargoOrdinalFit(
  theme: ResolvedVideoTheme,
  parcelIndex: number,
): TextFitHint {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    slotId: `parcels.${parcelIndex}.ordinal`,
    fieldPath: ["parcels", parcelIndex],
    container: {
      left: -18,
      top: -18,
      width: 36,
      height: 36,
      radius: scales.corner(theme.semantic.corner.chip),
      stroke: scales.stroke(theme.semantic.stroke.default) / 2,
    },
  };
}

/** Ink boxes of the three parcel symbols in the parcel's own coordinates. */
const DIAGONAL_HALF_STROKE = 0.5 / Math.SQRT2;
export const CARGO_SYMBOL_BOXES: Readonly<
  Record<"grain" | "blanket" | "tool", StockObstacleBox>
> = {
  grain: {
    xMin: -14 - DIAGONAL_HALF_STROKE,
    xMax: -4 + DIAGONAL_HALF_STROKE,
    yMin: -11 - DIAGONAL_HALF_STROKE,
    yMax: 0,
  },
  blanket: { xMin: -14.5, xMax: -3.5, yMin: -10.5, yMax: 0.5 },
  tool: {
    xMin: -13 - DIAGONAL_HALF_STROKE,
    xMax: -1 + DIAGONAL_HALF_STROKE,
    yMin: -12 - DIAGONAL_HALF_STROKE,
    yMax: DIAGONAL_HALF_STROKE,
  },
};

/** A numeral drawn in raw SVG attributes, as the parcel legend and token do. */
type CargoRawSlotOptions = Readonly<{
  theme: ResolvedVideoTheme;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  roleName: "secondary" | "value";
  text: string;
  x: number;
  y: number;
  anchor: "start" | "middle";
  fit?: TextFitHint;
}>;

export function getCargoRawSlot(
  options: CargoRawSlotOptions,
): SingleLineTextSlot {
  const { theme, slotId, fieldPath, roleName, text, x, y, anchor, fit } =
    options;
  const selected = theme.semantic.text.graphic[roleName];
  const role: ResolvedTypeStyle = {
    ...selected,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
  return {
    item: CARGO_ITEM,
    slotId,
    fieldPath,
    tokenPath: `text.graphic.${roleName}`,
    text,
    role,
    fontSize: role.fontSize,
    x,
    y,
    width: fit?.bounds?.width ?? STOCK_TEXT_CANVAS.width,
    anchor,
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    availableBounds: fit?.bounds ?? STOCK_TEXT_CANVAS,
  };
}
