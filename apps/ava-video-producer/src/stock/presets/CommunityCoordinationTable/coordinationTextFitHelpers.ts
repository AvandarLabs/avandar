import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./CommunityCoordinationTable.schema";

/** Half of an unscaled one pixel SVG stroke. */
const UNIT_HALF_STROKE = 0.5;

type LabelFitOptions = {
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
};

type RingFitOptions = LabelFitOptions & {
  theme: ResolvedVideoTheme;
  centerX: number;
  centerY: number;
};

type RequestCardFitOptions = {
  theme: ResolvedVideoTheme;
  index: number;
};

type LegendKeyFitOptions = {
  theme: ResolvedVideoTheme;
  input: Input;
  index: number;
  rowY: number;
};

type OrdinalFitOptions = {
  theme: ResolvedVideoTheme;
  input: Input;
  index: number;
  x: number;
  y: number;
};

/** A wrapped label that may use the whole canvas. */
export function getCoordinationLabelFit({
  slotId,
  fieldPath,
}: Readonly<LabelFitOptions>): TextFitHint {
  return { slotId, fieldPath, bounds: STOCK_TEXT_CANVAS };
}

/** A letter or number centred in a ring of radius nine. */
export function getCoordinationRingFit({
  theme,
  slotId,
  fieldPath,
  centerX,
  centerY,
}: Readonly<RingFitOptions>): TextFitHint {
  return {
    slotId,
    fieldPath,
    container: {
      left: centerX - 9,
      top: centerY - 9,
      width: 18,
      height: 18,
      radius: 9,
      stroke: UNIT_HALF_STROKE,
    },
    unsupportedGeometry:
      theme.semantic.sketch.shape.roughness > 0 ? "rough-shape" : undefined,
  };
}

/** The request card that holds a place's request copy. */
export function getCoordinationRequestCardFit({
  theme,
  index,
}: Readonly<RequestCardFitOptions>): TextFitHint {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    slotId: `places.${index}.requestLabel`,
    fieldPath: ["places", index, "requestLabel"],
    container: {
      left: 36,
      top: 158 + 108 * index,
      width: 284,
      height: 54,
      radius: scales.corner(theme.semantic.corner.chip),
      stroke: UNIT_HALF_STROKE,
    },
    unsupportedGeometry:
      theme.semantic.sketch.box.roughness > 0 ? "rough-box" : undefined,
  };
}

/** The legend marker that holds a team's number. */
export function getCoordinationLegendKeyFit({
  theme,
  input,
  index,
  rowY,
}: Readonly<LegendKeyFitOptions>): TextFitHint {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    slotId: `teams.${index}.legendKey`,
    fieldPath: ["teams", index],
    container: {
      left: 634,
      top: rowY - 14,
      width: 16,
      height: 18,
      radius:
        input.markerStyle === "flags"
          ? 0
          : scales.corner(theme.semantic.corner.chip),
      stroke: UNIT_HALF_STROKE,
    },
    unsupportedGeometry:
      theme.semantic.sketch.box.roughness > 0 ? "rough-box" : undefined,
  };
}

/** The map token that holds a team's number at its current pose. */
export function getCoordinationOrdinalFit({
  theme,
  input,
  index,
  x,
  y,
}: Readonly<OrdinalFitOptions>): TextFitHint {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const stroke = scales.stroke(theme.semantic.stroke.default) / 2;
  const isFlag = input.markerStyle === "flags";
  const isWood = input.markerStyle === "wooden-pieces";
  const roughness = isWood
    ? theme.semantic.sketch.box.roughness
    : theme.semantic.sketch.shape.roughness;
  return {
    slotId: `teams.${index}.ordinal`,
    fieldPath: ["teams", index],
    container: {
      left: isFlag ? x - 6 : x - 7,
      top: y - 9,
      width: isFlag ? 13 : 14,
      height: isFlag ? 16 : 18,
      radius: isFlag ? 0 : scales.corner(theme.semantic.corner.chip),
      stroke,
    },
    unsupportedGeometry:
      roughness > 0 ? (isWood ? "rough-box" : "rough-shape") : undefined,
  };
}
