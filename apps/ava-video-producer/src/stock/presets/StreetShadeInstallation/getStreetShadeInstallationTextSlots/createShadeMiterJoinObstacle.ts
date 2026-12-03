import { getStrokeTangentMiterJoinPolygon } from "../../../primitives/getStrokeObstacleBoxes";
import type { ShadeMotionKind } from "../StreetShadeInstallationTextGeometry";
import type { ShadeObstacle, ShadePoint } from "./clearShadeObstacleBands";

type TangentJoinOptions = {
  vertex: ShadePoint;
  incomingDirection: ShadePoint;
  outgoingDirection: ShadePoint;
  halfStroke: number;
  kind: "box" | "shape" | "static";
  motions: readonly ShadeMotionKind[];
};

/** Creates an exact 4-vertex SVG miter quad or 3-vertex bevel fallback. */
export function createShadeMiterJoinObstacle(
  options: Readonly<TangentJoinOptions>,
): ShadeObstacle[] {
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
