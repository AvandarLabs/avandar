import {
  getStrokeObstacleBoxes,
  getStrokeSegmentBox,
  type StrokePoint,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

const PERSON_BASE_SIZE = 48;

/** Returns segment and miter/bevel-join obstacle boxes for a closed polygon. */
export function getFractionClosedPolygonBoxes(
  points: readonly StrokePoint[],
  halfStroke: number,
): StockObstacleBox[] {
  return getStrokeObstacleBoxes({ points, halfStroke, closed: true });
}

/** Returns exact butt-cap bounds for one straight stroke segment. */
export function getFractionSegmentBox(
  start: StrokePoint,
  end: StrokePoint,
  halfStroke: number,
): StockObstacleBox {
  return getStrokeSegmentBox({ startPoint: start, endPoint: end, halfStroke });
}

/** Returns head and body bounds for a standing `PersonGlyph`. */
export function getFractionPersonBoxes(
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

/** Shifts obstacle boxes by `-deltaX` into a moving label's canonical frame. */
export function shiftFractionObstacleBoxes(
  boxes: readonly StockObstacleBox[],
  deltaX: number,
): StockObstacleBox[] {
  return boxes.map((box) => {
    return {
      xMin: box.xMin - deltaX,
      xMax: box.xMax - deltaX,
      yMin: box.yMin,
      yMax: box.yMax,
    };
  });
}
