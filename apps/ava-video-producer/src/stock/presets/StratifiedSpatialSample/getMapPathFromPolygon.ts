import { getMapPointFromPosition } from "./getMapPointFromPosition";
import type { Input } from "./StratifiedSpatialSample.schema";

/** The outline of a part as a path on the canvas. */
export function getMapPathFromPolygon(
  polygon: Input["strata"][number]["polygon"],
): string {
  const corners = polygon.map((position) => {
    const { x, y } = getMapPointFromPosition(position);
    return `${x} ${y}`;
  });
  return `M${corners.join("L")}Z`;
}
