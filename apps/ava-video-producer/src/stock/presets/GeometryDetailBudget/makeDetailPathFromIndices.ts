import { getPlotPointFromVertex } from "./getPlotPointFromVertex";
import type { Input } from "./GeometryDetailBudget.schema";

/** The line through some of the points, each at its own place. */
export function makeDetailPathFromIndices({
  vertices,
  indices,
}: Readonly<{
  vertices: Input["vertices"];
  indices: readonly number[];
}>): string {
  return indices
    .map((index, position) => {
      const { x, y } = getPlotPointFromVertex(vertices[index]);
      return `${position ? "L" : "M"}${x} ${y}`;
    })
    .join(" ");
}
