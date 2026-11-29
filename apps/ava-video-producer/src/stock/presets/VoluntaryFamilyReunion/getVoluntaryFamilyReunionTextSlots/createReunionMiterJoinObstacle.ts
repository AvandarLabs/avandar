import { getStrokeTangentMiterJoinPolygon } from "../../../primitives/getStrokeObstacleBoxes";
import type { ReunionMotionKind } from "../VoluntaryFamilyReunionTextGeometry";
import type {
  ReunionObstacle,
  ReunionPoint,
} from "./clearReunionObstacleBands";

type TangentJoinOptions = {
  vertex: ReunionPoint;
  incomingDirection: ReunionPoint;
  outgoingDirection: ReunionPoint;
  halfStroke: number;
  kind: "box" | "shape" | "static";
  motions: readonly ReunionMotionKind[];
};

/** Creates an exact 4-vertex SVG miter quad or 3-vertex bevel fallback. */
export function createReunionMiterJoinObstacle(
  options: Readonly<TangentJoinOptions>,
): ReunionObstacle[] {
  const {
    vertex,
    incomingDirection,
    outgoingDirection,
    halfStroke,
    kind,
    motions,
  } = options;
  const points = getStrokeTangentMiterJoinPolygon({
    vertexPoint: vertex,
    incomingDirection,
    outgoingDirection,
    halfStroke,
  });
  return points ? [{ shape: "polygon", points, kind, motions }] : [];
}
