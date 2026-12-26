import { CHART, GUTTERS } from "../clusterPlaces.constants";
import type { Point } from "../../../graphics-common/graphicCommon.types";
import type { ClusterChart } from "./getChartFromInput";

/** From the end of a line to its block. */
const UNIT_REACH = 2;
/** From a line to a stack it passes over, the nearest first. */
const LANE_ROOMS = [7, 15];
/** From a line that goes down beside a stack to its blocks. */
const DROP_ROOMS = [7, 14];

/** From the strip beside the map to a block, over all stacks between them. */
export function getChartWays({
  chart: { columns, units },
  index,
}: Readonly<{ chart: ClusterChart; index: number }>): Point[][] {
  const { x, y, width, height } = units[index];
  const end = { x: x - UNIT_REACH, y: y + height / 2 };
  const column = columns.findIndex((candidate) => {
    return Math.abs(candidate.x - x - width / 2) < 1;
  });
  const top = Math.min(
    ...columns.slice(0, column).map((other) => {
      return other.top;
    }),
  );
  if (end.y <= top - LANE_ROOMS[0]) {
    return GUTTERS.map((gutter) => {
      return [{ x: gutter, y: end.y }, end];
    });
  }
  const side = (columns[column].width - width) / 2;
  return LANE_ROOMS.flatMap((laneRoom) => {
    const lane = top - laneRoom;
    return DROP_ROOMS.flatMap((dropRoom) => {
      return lane < CHART.top || dropRoom > side
        ? []
        : GUTTERS.map((gutter) => {
            return [
              { x: gutter, y: lane },
              { x: x - dropRoom, y: lane },
              { x: x - dropRoom, y: end.y },
              end,
            ];
          });
    });
  });
}
