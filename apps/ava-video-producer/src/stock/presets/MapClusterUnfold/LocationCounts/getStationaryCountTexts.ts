import { propEq } from "@avandar/utils";
import { getClusterPointPositionFromPoint } from "../getClusterPointPositionFromPoint";
import type { Input } from "../MapClusterUnfold.schema";

/** Returns the count text a stationary badge can paint as other points pass. */
export function getStationaryCountTexts(
  input: Input,
  location: Readonly<{ x: number; y: number }>,
): readonly string[] {
  const positions = input.points.map((point) => {
    const cluster = input.clusters.find(propEq("id", point.clusterId))!;
    return [
      getClusterPointPositionFromPoint({ point, cluster, grouping: 0 }),
      getClusterPointPositionFromPoint({ point, cluster, grouping: 1 }),
    ] as const;
  });
  const guaranteedMembers = positions.filter(([source]) => {
    return (
      source.isStationary && source.x === location.x && source.y === location.y
    );
  }).length;
  // A moving point can join only if both endpoint intervals reach the badge.
  const possibleVisitors = positions.filter(([source, target]) => {
    return (
      !source.isStationary &&
      location.x >= Math.min(source.x, target.x) &&
      location.x <= Math.max(source.x, target.x) &&
      location.y >= Math.min(source.y, target.y) &&
      location.y <= Math.max(source.y, target.y)
    );
  }).length;
  const minimum = Math.max(2, guaranteedMembers);
  const maximum = guaranteedMembers + possibleVisitors;
  return Array.from({ length: maximum - minimum + 1 }, (_, index) => {
    return String(minimum + index);
  });
}
