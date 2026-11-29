import { getStrokeObstaclePolygons } from "../../../primitives/getStrokeObstacleBoxes";
import type { BallotMotionKind } from "../ResidentBudgetBallotsTextGeometry";
import type { BallotObstacle, BallotPoint } from "./clearBallotObstacleBands";

type PolylineObstacleOptions = {
  points: readonly BallotPoint[];
  halfStroke: number;
  kind: "box" | "shape" | "static";
  motions: readonly BallotMotionKind[];
  closed?: boolean;
};

/** Creates stroked segment and SVG miter (or bevel) polyline obstacles. */
export function getBallotPolylinePolygons(
  options: Readonly<PolylineObstacleOptions>,
): BallotObstacle[] {
  const { points, halfStroke, kind, motions, closed = false } = options;
  return getStrokeObstaclePolygons({ points, halfStroke, closed }).map(
    (polygon) => {
      return { shape: "polygon", points: polygon, kind, motions };
    },
  );
}
