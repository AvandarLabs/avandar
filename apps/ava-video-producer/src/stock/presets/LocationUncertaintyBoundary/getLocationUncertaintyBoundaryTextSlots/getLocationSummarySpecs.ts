import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../LocationUncertaintyBoundary.schema";

/** Authored header or summary label spec for Location Uncertainty Boundary. */
export type LocationSummarySpec = Readonly<{
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
}>;

function _createSpec(
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  placement: readonly [number, number, number, FitTextSize, number],
): LocationSummarySpec {
  const [x, y, width, fontSize, maxLines] = placement;
  return { fieldPath, text, x, y, width, fontSize, maxLines };
}

function _getHeaderSpecs(input: Readonly<Input>): LocationSummarySpec[] {
  return [
    _createSpec(["copy", "context"], input.copy.context, [50, 30, 850, 16, 2]),
    _createSpec(["copy", "nominal"], input.copy.nominal, [50, 95, 360, 14, 3]),
    _createSpec(
      ["copy", "possible"],
      input.copy.possible,
      [480, 67, 420, 14, 3],
    ),
    _createSpec(["copy", "unit"], input.copy.unit, [480, 282, 420, 12, 3]),
  ];
}

function _getFooterSpecs(
  input: Readonly<Input>,
  definiteCount: number,
): LocationSummarySpec[] {
  return [
    _createSpec(
      ["copy", "definite"],
      input.copy.definite,
      [50, 535, 270, 12, 3],
    ),
    _createSpec(
      ["summary", "definite"],
      String(definiteCount),
      [50, 586, 270, 16, 1],
    ),
    _createSpec(
      ["copy", "unresolved"],
      input.copy.unresolved,
      [350, 535, 270, 12, 3],
    ),
    _createSpec(
      ["summary", "unresolved"],
      String(input.locations.length - definiteCount),
      [350, 586, 270, 16, 1],
    ),
    _createSpec(["copy", "total"], input.copy.total, [650, 520, 250, 12, 4]),
    _createSpec(
      ["summary", "total"],
      String(input.locations.length),
      [650, 586, 48, 16, 1],
    ),
  ];
}

/** Lists all ten stationary header and summary label specifications. */
export function getLocationSummarySpecs(
  input: Readonly<Input>,
  definiteCount: number,
): LocationSummarySpec[] {
  return [..._getHeaderSpecs(input), ..._getFooterSpecs(input, definiteCount)];
}
