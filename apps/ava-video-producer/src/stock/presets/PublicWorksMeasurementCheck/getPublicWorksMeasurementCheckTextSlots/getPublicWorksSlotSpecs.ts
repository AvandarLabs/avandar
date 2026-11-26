import {
  getMeasurementDifferenceFromInput,
  type PublicWorksMotionKind,
} from "../PublicWorksMeasurementCheckTextGeometry";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../PublicWorksMeasurementCheck.schema";

/** Authored geometry and motion flags for one measurement caption slot. */
export type PublicWorksSlotSpec = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
  onlyDifferenceVisible: boolean;
  ownMotions: readonly PublicWorksMotionKind[];
};

const NO_MOTIONS: readonly PublicWorksMotionKind[] = [];
const REVEAL_MOTIONS: readonly PublicWorksMotionKind[] = ["reveal"];

function _createSpec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  geometry: readonly [number, number, number, FitTextSize, number],
  onlyDifferenceVisible = false,
): PublicWorksSlotSpec {
  const [x, y, width, fontSize, maxLines] = geometry;
  return {
    fieldPath,
    text,
    x,
    y,
    width,
    fontSize,
    maxLines,
    onlyDifferenceVisible,
    ownMotions: onlyDifferenceVisible ? REVEAL_MOTIONS : NO_MOTIONS,
  };
}

function _getSpecificationSpecs(input: Readonly<Input>): PublicWorksSlotSpec[] {
  return [
    _createSpec(
      ["labels", "example"],
      input.labels.example,
      [48, 40, 864, 16, 2],
    ),
    _createSpec(
      ["labels", "specification"],
      input.labels.specification,
      [48, 80, 410, 16, 3],
    ),
    _createSpec(
      ["specification", "label"],
      input.specification.label,
      [48, 145, 410, 16, 3],
    ),
    _createSpec(
      ["specification", "length"],
      String(input.specification.length),
      [48, 219, 410, 20, 1],
    ),
    _createSpec(
      ["specification", "unit"],
      input.specification.unit,
      [48, 245, 410, 14, 3],
    ),
  ];
}

function _getObservationAndObserverSpecs(
  input: Readonly<Input>,
): PublicWorksSlotSpec[] {
  return [
    _createSpec(
      ["labels", "observation"],
      input.labels.observation,
      [505, 80, 410, 16, 3],
    ),
    _createSpec(
      ["observation", "label"],
      input.observation.label,
      [505, 145, 410, 16, 3],
    ),
    _createSpec(
      ["observation", "length"],
      String(input.observation.length),
      [505, 219, 410, 20, 1],
    ),
    _createSpec(
      ["observation", "sourceLabel"],
      input.observation.sourceLabel,
      [505, 245, 410, 12, 2],
    ),
    _createSpec(
      ["observers", 0, "label"],
      input.observers[0].label,
      [100, 485, 335, 14, 3],
    ),
    _createSpec(
      ["observers", 1, "label"],
      input.observers[1].label,
      [550, 485, 335, 14, 3],
    ),
  ];
}

function _getDifferenceSpecs(input: Readonly<Input>): PublicWorksSlotSpec[] {
  if (!input.showDifference) {
    return [];
  }
  const difference = getMeasurementDifferenceFromInput(input);
  return [
    _createSpec(
      ["labels", "difference"],
      input.labels.difference,
      [48, 556, 410, 14, 3],
      true,
    ),
    _createSpec(
      ["difference", "value"],
      `${difference > 0 ? "+" : ""}${difference} ${input.specification.unit}`,
      [505, 556, 410, 14, 3],
      true,
    ),
  ];
}

/** Returns every authored caption slot descriptor for the measurement check. */
export function getPublicWorksSlotSpecs(
  input: Readonly<Input>,
): PublicWorksSlotSpec[] {
  return [
    ..._getSpecificationSpecs(input),
    ..._getObservationAndObserverSpecs(input),
    ..._getDifferenceSpecs(input),
  ];
}
