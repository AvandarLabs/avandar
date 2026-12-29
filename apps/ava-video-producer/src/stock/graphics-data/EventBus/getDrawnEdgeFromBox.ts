import {
  getDrawnOutlineFromBox,
  type DrawnBox,
} from "./getDrawnOutlineFromBox";

type Options = DrawnBox &
  Readonly<{
    /** Where along the box the edge is read. */
    x: number;
    side: "top" | "bottom";
  }>;

/**
 * The outer painted edge over or under a box that `BusBox` draws by hand, at
 * one place along it. The line wanders up to 1.5 units around its box and lies
 * elsewhere at every `x`, so what lands on it has to follow the line.
 */
export function getDrawnEdgeFromBox({
  x,
  side,
  ...drawn
}: Readonly<Options>): number {
  const { box, strokeWidth } = drawn;
  const middle = box.y + box.height / 2;
  const crossings = getDrawnOutlineFromBox(drawn)
    .flatMap((points) => {
      return points.slice(1).flatMap((end, index) => {
        const start = points[index];
        const share = (x - start.x) / (end.x - start.x);
        return share >= 0 && share <= 1
          ? [start.y + share * (end.y - start.y)]
          : [];
      });
    })
    .filter((y) => {
      return side === "top" ? y < middle : y > middle;
    });
  const nominal = side === "top" ? box.y : box.y + box.height;
  const edges = crossings.length > 0 ? crossings : [nominal];
  return side === "top"
    ? Math.min(...edges) - strokeWidth / 2
    : Math.max(...edges) + strokeWidth / 2;
}
