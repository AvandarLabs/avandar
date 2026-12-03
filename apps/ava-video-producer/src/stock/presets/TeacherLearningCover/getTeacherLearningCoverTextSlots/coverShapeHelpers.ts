import {
  getStrokeObstacleBoxes,
  type StrokePoint,
} from "../../../primitives/getStrokeObstacleBoxes";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";

const PERSON_BASE_SIZE = 48;

/** Returns butt-cap and miter-join obstacle boxes for an open polyline. */
export function getCoverPolylineBoxes(
  points: readonly StrokePoint[],
  halfStroke: number,
): StockObstacleBox[] {
  return getStrokeObstacleBoxes({ points, halfStroke });
}

/** Returns round-cap and miter-join boxes for a teaching-hand polyline. */
export function getCoverRoundCapPolylineBoxes(
  points: readonly StrokePoint[],
  halfStroke: number,
): StockObstacleBox[] {
  const base = getCoverPolylineBoxes(points, halfStroke);
  const caps = [points[0], points[points.length - 1]].map((endpoint) => {
    return {
      xMin: endpoint.x - halfStroke,
      xMax: endpoint.x + halfStroke,
      yMin: endpoint.y - halfStroke,
      yMax: endpoint.y + halfStroke,
    };
  });
  return [...base, ...caps];
}

/** Returns head and body bounds for a standing or seated `PersonGlyph`. */
export function getCoverPersonBoxes(
  centerX: number,
  centerY: number,
  size: number,
  posture: "standing" | "seated",
  personHalf: number,
): StockObstacleBox[] {
  const scale = size / PERSON_BASE_SIZE;
  const strokeHalf = personHalf * scale;
  const maxX = posture === "seated" ? 12 : 10;
  const maxY = posture === "seated" ? 24 : 25;
  return [
    {
      xMin: centerX - 7 * scale - strokeHalf,
      xMax: centerX + 7 * scale + strokeHalf,
      yMin: centerY - 21 * scale - strokeHalf,
      yMax: centerY - 7 * scale + strokeHalf,
    },
    {
      xMin: centerX - 10 * scale - strokeHalf,
      xMax: centerX + maxX * scale + strokeHalf,
      yMin: centerY - 4 * scale - strokeHalf,
      yMax: centerY + maxY * scale + strokeHalf,
    },
  ];
}
