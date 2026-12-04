import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { AID_CARGO_ITEM } from "./AidCargoModeHandoffTextGeometry";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitHint } from "../../textFit/textFit.types";

type CargoOrdinalFitOptions = {
  theme: ResolvedVideoTheme;
  parcelIndex: number;
};

type CargoRawSlotOptions = {
  theme: ResolvedVideoTheme;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  roleName: "secondary" | "value";
  text: string;
  x: number;
  y: number;
  anchor: "start" | "middle";
  fit?: TextFitHint;
};

/**
 * A wrapped label that may use the whole canvas, identified by the input
 * field it shows.
 */
export function getCargoLabelFit(
  fieldPath: ReadonlyArray<string | number>,
): TextFitHint {
  return { slotId: fieldPath.join("."), fieldPath, bounds: STOCK_TEXT_CANVAS };
}

/** The box a parcel's ordinal sits in, in the parcel's own coordinates. */
export function getCargoOrdinalFit({
  theme,
  parcelIndex,
}: Readonly<CargoOrdinalFitOptions>): Required<
  Pick<TextFitHint, "slotId" | "fieldPath" | "container">
> {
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

/** Declares a raw SVG numeral for the parcel legend and token. */
export function getCargoRawSlot(
  options: Readonly<CargoRawSlotOptions>,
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
    item: AID_CARGO_ITEM,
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
