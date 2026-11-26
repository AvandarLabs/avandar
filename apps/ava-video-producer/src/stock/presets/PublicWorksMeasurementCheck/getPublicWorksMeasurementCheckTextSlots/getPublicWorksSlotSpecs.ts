import { getMeasurementDifferenceFromInput } from "../PublicWorksMeasurementCheckTextGeometry";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PublicWorksMeasurementCheck.schema";

/** Authored geometry and neighbor flags for one measurement caption slot. */
export type PublicWorksSlotSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  hasBoxNeighbor: boolean;
  hasShapeNeighbor: boolean;
  onlyDifferenceVisible: boolean;
};

function _spec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  geometry: readonly [number, number, number, FitTextSize, number],
  flags: readonly [boolean, boolean, boolean] = [false, false, false],
): PublicWorksSlotSpec {
  const [x, y, width, fontSize, maxLines] = geometry;
  const [hasBoxNeighbor, hasShapeNeighbor, onlyDifferenceVisible] = flags;
  return {
    fieldPath,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
    hasBoxNeighbor,
    hasShapeNeighbor,
    onlyDifferenceVisible,
  };
}

function _getDifferenceSpecs(input: Readonly<Input>): PublicWorksSlotSpec[] {
  if (!input.showDifference) {
    return [];
  }
  const difference = getMeasurementDifferenceFromInput(input);
  return [
    _spec(
      ["labels", "difference"],
      input.labels.difference,
      [48, 556, 410, 14, 3],
      [false, false, true],
    ),
    _spec(
      ["difference", "value"],
      `${difference > 0 ? "+" : ""}${difference} ${input.specification.unit}`,
      [505, 556, 410, 14, 3],
      [false, false, true],
    ),
  ];
}

/** Returns every authored caption slot descriptor for the measurement check. */
export function getPublicWorksSlotSpecs(
  input: Readonly<Input>,
): PublicWorksSlotSpec[] {
  return [
    _spec(["labels", "example"], input.labels.example, [48, 40, 864, 16, 2]),
    _spec(
      ["labels", "specification"],
      input.labels.specification,
      [48, 80, 410, 16, 3],
    ),
    _spec(
      ["specification", "label"],
      input.specification.label,
      [48, 145, 410, 16, 3],
    ),
    _spec(
      ["specification", "length"],
      String(input.specification.length),
      [48, 219, 410, 20, 1],
    ),
    _spec(
      ["specification", "unit"],
      input.specification.unit,
      [48, 245, 410, 14, 3],
      [true, false, false],
    ),
    _spec(
      ["labels", "observation"],
      input.labels.observation,
      [505, 80, 410, 16, 3],
    ),
    _spec(
      ["observation", "label"],
      input.observation.label,
      [505, 145, 410, 16, 3],
    ),
    _spec(
      ["observation", "length"],
      String(input.observation.length),
      [505, 219, 410, 20, 1],
    ),
    _spec(
      ["observation", "sourceLabel"],
      input.observation.sourceLabel,
      [505, 245, 410, 12, 2],
      [true, false, false],
    ),
    _spec(
      ["observers", 0, "label"],
      input.observers[0].label,
      [100, 485, 335, 14, 3],
      [false, true, false],
    ),
    _spec(
      ["observers", 1, "label"],
      input.observers[1].label,
      [550, 485, 335, 14, 3],
      [false, true, false],
    ),
    ..._getDifferenceSpecs(input),
  ];
}
