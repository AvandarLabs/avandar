import { propEq } from "@avandar/utils";
import { getClusterPointPositionFromPoint } from "../getClusterPointPositionFromPoint";
import type { Input } from "../MapClusterUnfold.schema";

/**
 * Bounds the stationary badge counts that `LocationCounts` checks. A
 * moving point counts as possible if both endpoint intervals reach the
 * location. Such points may reach it at different times, so the range can
 * include counts that never occur in one frame.
 */
export function getStationaryCountTextsFromInputAndLocation(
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
  const numGuaranteedMembers = positions.filter(([source]) => {
    return (
      source.isStationary && source.x === location.x && source.y === location.y
    );
  }).length;
  const numPossibleVisitors = positions.filter(([source, target]) => {
    return (
      !source.isStationary &&
      location.x >= Math.min(source.x, target.x) &&
      location.x <= Math.max(source.x, target.x) &&
      location.y >= Math.min(source.y, target.y) &&
      location.y <= Math.max(source.y, target.y)
    );
  }).length;
  const minimumCount = Math.max(2, numGuaranteedMembers);
  const maximumCount = numGuaranteedMembers + numPossibleVisitors;
  return Array.from({ length: maximumCount - minimumCount + 1 }, (_, index) => {
    return String(minimumCount + index);
  });
}
