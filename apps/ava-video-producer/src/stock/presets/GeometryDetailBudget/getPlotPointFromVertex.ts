import { PLOT } from "./detailPlaces.constants";
import type { Input } from "./GeometryDetailBudget.schema";

/** Where a point of the data lies on the stage. */
export function getPlotPointFromVertex([x, y]: Readonly<
  Input["vertices"][number]
>): { x: number; y: number } {
  return { x: PLOT.x + x * PLOT.unit, y: PLOT.y + y * PLOT.unit };
}
