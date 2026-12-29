import { propEq } from "@avandar/utils";
import { getClusterPointPositionFromPoint } from "../getClusterPointPositionFromPoint";
import {
  LOCATION_BADGE_RADIUS,
  POINT_MARK,
} from "../MapClusterUnfold.constants";
import type { Input } from "../MapClusterUnfold.schema";
import type { ClusterPhase } from "./getClusterPhase";

type Position = { x: number; y: number };

/** One place on the map, with every point that is there on a frame. */
export type ClusterPlace = Position & {
  /** The points there, as indexes in the input. */
  members: number[];
  /** The first of them that never moves. */
  stationaryIndex: number | undefined;
  /** Whether it shows how many points it holds. */
  isCounted: boolean;
  /** Whether another place is too close for a mark of the usual size. */
  isCrowded: boolean;
  /** The size of its mark, which leaves the marks around it free. */
  markRadius: number;
};

type PointPosition = Position & {
  isStationary: boolean;
  /** Points of one course set out from one place for the same group. */
  course: string;
};

/** Whether a place counts its points: they came, or they never parted. */
function _getIsCounted({
  members,
  phase,
}: Readonly<{
  members: readonly PointPosition[];
  phase: ClusterPhase;
}>): boolean {
  if (phase.name === "together") {
    return true;
  }
  const hasStationary = members.some(({ isStationary }) => {
    return isStationary;
  });
  const isOneCourse = members.every(({ course }) => {
    return course === members[0].course;
  });
  // Points that only cross each other are not counted.
  return (
    members.length > 1 &&
    (phase.name === "apart" || hasStationary || isOneCourse)
  );
}

/** The space around a place, and the mark that keeps clear of the others. */
function _getRoom({
  place,
  others,
}: Readonly<{
  place: Position & { isCounted: boolean };
  others: ReadonlyArray<Position & { isCounted: boolean }>;
}>): Pick<ClusterPlace, "isCrowded" | "markRadius"> {
  const { radius, leastRadius, gap } = POINT_MARK;
  const getFullRadius = ({ isCounted }: { isCounted: boolean }): number => {
    return isCounted ? LOCATION_BADGE_RADIUS : radius;
  };
  const rooms = others.map((other) => {
    const distance = Math.hypot(other.x - place.x, other.y - place.y) - gap;
    const reach = getFullRadius(place) + getFullRadius(other);
    const isCrowded = distance < reach;
    return {
      isCrowded,
      markRadius:
        other.isCounted && !isCrowded
          ? distance - LOCATION_BADGE_RADIUS
          : distance / 2,
    };
  });
  const least = rooms.reduce<number>((smallest, room) => {
    return Math.min(smallest, room.markRadius);
  }, radius);
  return {
    isCrowded: rooms.some(({ isCrowded }) => {
      return isCrowded;
    }),
    markRadius: Math.max(leastRadius, least),
  };
}

/** Every place that holds a point on a frame, in the order of the points. */
export function getClusterPlaces({
  input: { points, clusters },
  phase,
}: Readonly<{ input: Input; phase: ClusterPhase }>): ClusterPlace[] {
  const positions = points.map((point): PointPosition => {
    const cluster = clusters.find(propEq("id", point.clusterId))!;
    const { grouping } = phase;
    return {
      ...getClusterPointPositionFromPoint({ point, cluster, grouping }),
      course: [point.x, point.y, cluster.x, cluster.y].join(" "),
    };
  });
  const places = positions.flatMap((position, index) => {
    const members = positions.flatMap((other, member) => {
      const isHere = other.x === position.x && other.y === position.y;
      return isHere ? [member] : [];
    });
    return members[0] === index
      ? [
          {
            x: position.x,
            y: position.y,
            members,
            stationaryIndex: members.find((member) => {
              return positions[member].isStationary;
            }),
            isCounted: _getIsCounted({
              phase,
              members: members.map((member) => {
                return positions[member];
              }),
            }),
          },
        ]
      : [];
  });
  return places.map((place) => {
    const others = places.filter((other) => {
      return other !== place;
    });
    return { ...place, ..._getRoom({ place, others }) };
  });
}
