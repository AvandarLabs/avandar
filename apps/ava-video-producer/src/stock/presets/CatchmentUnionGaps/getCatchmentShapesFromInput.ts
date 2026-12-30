import { getMapPointFromPosition } from "./getMapPointFromPosition";
import type { Input } from "./CatchmentUnionGaps.schema";

/** An area as it lies on the stage. */
type CatchmentShape = Input["catchments"][number] & {
  /** Its corners as SVG `points`. */
  points: string;
};

/** The areas on the stage, in the order of the input. */
export function getCatchmentShapesFromInput({
  catchments,
}: Readonly<Pick<Input, "catchments">>): CatchmentShape[] {
  return catchments.map((catchment) => {
    const points = catchment.polygon.map((position) => {
      const { x, y } = getMapPointFromPosition(position);
      return `${x},${y}`;
    });
    return { ...catchment, points: points.join(" ") };
  });
}
