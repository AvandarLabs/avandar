type RoadShape = {
  kind: "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
};

/** The straight line between two ends, as a shape. */
export function getShapeFromRoadEnds([from, to]: ReadonlyArray<
  Readonly<{ x: number; y: number }>
>): RoadShape {
  return {
    kind: "line",
    x1: from.x,
    y1: from.y,
    x2: to.x,
    y2: to.y,
  };
}
