import { GUTTERS } from "../clusterPlaces.constants";
import { getChartWays } from "./getChartWays";
import { getMapWays } from "./getMapWays";
import {
  getPointDistance,
  getSegmentDistance,
  getSegmentsFromPoints,
} from "./segmentDistanceHelpers";
import type { Point } from "../../../graphics-common/graphicCommon.types";
import type { CaseLink } from "./getCaseLinksFromInput";
import type { ClusterChart } from "./getChartFromInput";
import type { PinPlace } from "./pinPlaceHelpers";

/** From the middle of its pin to the beginning of a line. */
const PIN_REACH = 11;
/** From one line to another one of the same step. */
const LINE_ROOM = 8;

function _getLength(points: readonly Point[]): number {
  return points.slice(1).reduce((length, point, index) => {
    return length + getPointDistance(points[index], point);
  }, 0);
}

/** The line without the part that would lie on its own pin. */
function _leavePin([pin, corner, ...rest]: readonly Point[]): Point[] {
  const share = PIN_REACH / getPointDistance(pin, corner);
  const start = {
    x: pin.x + (corner.x - pin.x) * share,
    y: pin.y + (corner.y - pin.y) * share,
  };
  return [start, corner, ...rest];
}

function _getWay({
  chart,
  pins,
  index,
  drawn,
}: Readonly<{
  chart: ClusterChart;
  pins: readonly PinPlace[];
  index: number;
  /** The other lines of the same step. */
  drawn: ReadonlyArray<readonly Point[]>;
}>): Point[] | undefined {
  const mapWays = new Map<number, ReturnType<typeof getMapWays>>(
    GUTTERS.map((gutter) => {
      return [gutter, getMapWays({ pins, index, gutter })];
    }),
  );
  const ways = getChartWays({ chart, index })
    .flatMap((chartWay) => {
      return (mapWays.get(chartWay[0].x) ?? []).map((mapWay) => {
        const points = _leavePin([...mapWay, ...chartWay]);
        return { points, length: _getLength(points) };
      });
    })
    .sort((first, second) => {
      return first.length - second.length;
    });
  return ways.find(({ points }) => {
    return drawn.every((other) => {
      return getSegmentsFromPoints(points).every((segment) => {
        return getSegmentsFromPoints(other).every((otherSegment) => {
          return getSegmentDistance(segment, otherSegment) >= LINE_ROOM;
        });
      });
    });
  })?.points;
}

/**
 * The line from each investigated pin to its own block, by the ID of its
 * case. A line never touches another pin, a block it does not belong to, or
 * the other line of its step. A case whose line has no such way gets none: its
 * pin and its block still answer together.
 */
export function getGuideWays({
  chart,
  pins,
  links,
}: Readonly<{
  chart: ClusterChart;
  pins: readonly PinPlace[];
  links: readonly CaseLink[];
}>): ReadonlyMap<string, Point[]> {
  return links.reduce((ways, { id, index, cue }) => {
    const drawn = links.flatMap((other) => {
      const way = other.cue === cue ? ways.get(other.id) : undefined;
      return way ? [way] : [];
    });
    const way = _getWay({ chart, pins, index, drawn });
    return way ? new Map([...ways, [id, way]]) : ways;
  }, new Map<string, Point[]>());
}
