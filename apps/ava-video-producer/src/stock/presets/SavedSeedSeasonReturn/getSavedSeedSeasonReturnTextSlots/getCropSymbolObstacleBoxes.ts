import {
  createSeedMiterJoinObstacle,
  createSeedSegmentObstacle,
} from "./getSeedPolylinePolygons";
import type { Input } from "../SavedSeedSeasonReturn.schema";
import type { SeedObstacle } from "./clearSeedObstacleBands";

type CoordinateRange = Readonly<{ minimum: number; maximum: number }>;

function _evalCubicCoordinate(
  start: number,
  firstControl: number,
  secondControl: number,
  end: number,
  parameter: number,
): number {
  const inverse = 1 - parameter;
  return (
    inverse * inverse * inverse * start +
    3 * inverse * inverse * parameter * firstControl +
    3 * inverse * parameter * parameter * secondControl +
    parameter * parameter * parameter * end
  );
}

function _getQuadraticRoots(
  quadratic: number,
  linear: number,
  constant: number,
): number[] {
  if (Math.abs(quadratic) < 1e-12) {
    return Math.abs(linear) < 1e-12 ? [] : [-constant / linear];
  }
  const discriminant = linear * linear - 4 * quadratic * constant;
  if (discriminant < 0) {
    return [];
  }
  const rootDiscriminant = Math.sqrt(discriminant);
  return [
    (-linear - rootDiscriminant) / (2 * quadratic),
    (-linear + rootDiscriminant) / (2 * quadratic),
  ];
}

function _getCubicRange(
  start: number,
  firstControl: number,
  secondControl: number,
  end: number,
): CoordinateRange {
  const roots = _getQuadraticRoots(
    -start + 3 * firstControl - 3 * secondControl + end,
    2 * (start - 2 * firstControl + secondControl),
    firstControl - start,
  );
  const values = [
    start,
    end,
    ...roots
      .filter((root) => {
        return root > 0 && root < 1;
      })
      .map((root) => {
        return _evalCubicCoordinate(
          start,
          firstControl,
          secondControl,
          end,
          root,
        );
      }),
  ];
  return { minimum: Math.min(...values), maximum: Math.max(...values) };
}

function _getBeanObstacles(defaultHalf: number): SeedObstacle[] {
  const firstX = _getCubicRange(422, 402, 402, 414);
  const firstY = _getCubicRange(82, 80, 102, 100);
  const secondX = _getCubicRange(414, 430, 414, 422);
  const secondY = _getCubicRange(100, 98, 89, 82);
  return [
    {
      shape: "box",
      box: {
        xMin: Math.min(firstX.minimum, secondX.minimum) - defaultHalf,
        xMax: Math.max(firstX.maximum, secondX.maximum) + defaultHalf,
        yMin: Math.min(firstY.minimum, secondY.minimum) - defaultHalf,
        yMax: Math.max(firstY.maximum, secondY.maximum) + defaultHalf,
      },
      kind: "shape",
      motions: [],
    },
    ...createSeedMiterJoinObstacle({
      vertex: { x: 422, y: 82 },
      incomingDirection: { x: -8, y: 7 },
      outgoingDirection: { x: -20, y: -2 },
      halfStroke: defaultHalf,
      kind: "shape",
      motions: [],
    }),
    ...createSeedMiterJoinObstacle({
      vertex: { x: 414, y: 100 },
      incomingDirection: { x: -12, y: 2 },
      outgoingDirection: { x: 16, y: -2 },
      halfStroke: defaultHalf,
      kind: "shape",
      motions: [],
    }),
  ];
}

/**
 * Computes exact SVG obstacles for the authored bean cubic Bezier or grain
 * line-segment crop symbol at the active stroke half-width.
 */
export function getCropSymbolObstacleBoxes(
  symbol: Input["crop"]["symbol"],
  defaultHalf: number,
): SeedObstacle[] {
  if (symbol === "bean") {
    return _getBeanObstacles(defaultHalf);
  }
  return [
    ...createSeedSegmentObstacle({
      start: { x: 414, y: 80 },
      end: { x: 414, y: 102 },
      halfStroke: defaultHalf,
      kind: "shape",
      motions: [],
    }),
    ...createSeedSegmentObstacle({
      start: { x: 414, y: 88 },
      end: { x: 406, y: 82 },
      halfStroke: defaultHalf,
      kind: "shape",
      motions: [],
    }),
    ...createSeedSegmentObstacle({
      start: { x: 414, y: 94 },
      end: { x: 422, y: 86 },
      halfStroke: defaultHalf,
      kind: "shape",
      motions: [],
    }),
  ];
}
