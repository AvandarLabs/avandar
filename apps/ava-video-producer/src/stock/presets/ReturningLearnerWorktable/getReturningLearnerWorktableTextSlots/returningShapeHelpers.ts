import {
  getStrokeObstacleBoxes,
  type StrokePoint,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

const PERSON_BASE_SIZE = 48;

function _getQuadExtrema(
  first: number,
  control: number,
  end: number,
): number[] {
  const denominator = first - 2 * control + end;
  if (Math.abs(denominator) <= 1e-9) {
    return [first, end];
  }
  const ratio = (first - control) / denominator;
  if (ratio <= 0 || ratio >= 1) {
    return [first, end];
  }
  const rest = 1 - ratio;
  const value =
    rest * rest * first + 2 * rest * ratio * control + ratio * ratio * end;
  return [first, end, value];
}

/** Returns butt-cap and miter/bevel obstacle boxes for an open polyline. */
export function getPolylineObstacleBoxes(
  points: readonly StrokePoint[],
  halfStroke: number,
): StockObstacleBox[] {
  return getStrokeObstacleBoxes({ points, halfStroke });
}

/** Returns segment and miter/bevel-join obstacle boxes for a closed polygon. */
export function getClosedPolygonObstacleBoxes(
  points: readonly StrokePoint[],
  halfStroke: number,
): StockObstacleBox[] {
  return getStrokeObstacleBoxes({ points, halfStroke, closed: true });
}

/** Returns analytical stroke-expanded bounds for one quadratic Bezier curve. */
export function getQuadBezierObstacleBox(
  start: StrokePoint,
  control: StrokePoint,
  end: StrokePoint,
  halfStroke: number,
): StockObstacleBox {
  const xCoordinates = _getQuadExtrema(start.x, control.x, end.x);
  const yCoordinates = _getQuadExtrema(start.y, control.y, end.y);
  return {
    xMin: Math.min(...xCoordinates) - halfStroke,
    xMax: Math.max(...xCoordinates) + halfStroke,
    yMin: Math.min(...yCoordinates) - halfStroke,
    yMax: Math.max(...yCoordinates) + halfStroke,
  };
}

/** Returns exact head and body bounds for a standing `PersonGlyph`. */
export function getStandingPersonObstacleBoxes(
  centerX: number,
  centerY: number,
  size: number,
  personHalf: number,
): StockObstacleBox[] {
  const scale = size / PERSON_BASE_SIZE;
  const strokeHalf = personHalf * scale;
  return [
    {
      xMin: centerX - 7 * scale - strokeHalf,
      xMax: centerX + 7 * scale + strokeHalf,
      yMin: centerY - 21 * scale - strokeHalf,
      yMax: centerY - 7 * scale + strokeHalf,
    },
    {
      xMin: centerX - 10 * scale - strokeHalf,
      xMax: centerX + 10 * scale + strokeHalf,
      yMin: centerY - 4 * scale - strokeHalf,
      yMax: centerY + 25 * scale + strokeHalf,
    },
  ];
}
