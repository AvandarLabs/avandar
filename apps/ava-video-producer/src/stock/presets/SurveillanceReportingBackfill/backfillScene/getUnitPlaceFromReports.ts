import { CARD, CHART, CHIP, LANE, UNIT } from "../backfillPlaces.constants";
import { FIGURE_HEIGHT } from "../getFigureSize";
import {
  getRaisedLabelFromRoom,
  type RaisedLabel,
  type RaisedRoom,
} from "../getRaisedLabelFromRoom";
import {
  getCountY,
  getDayColumns,
  getDayCount,
  type Box,
} from "./dayColumnHelpers";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { Report } from "./getReportsFromInput";

/** Where the unit stands, and the box around its letters. */
export type UnitPlace = {
  room: RaisedRoom;
  label: RaisedLabel | undefined;
  box: Box;
};

type Options = {
  unit: string;
  reports: readonly Report[];
  numDays: number;
  role: ResolvedTypeStyle;
  themeSize: number;
  /** The type size of the numbers over the columns. */
  countSize: number;
};

/** Between the unit and a report that comes down beside it. */
const LANE_GAP = 6;

/** A room that ends right over the highest number under it. */
function _getRoom({
  unit,
  reports,
  numDays,
  countSize,
  width,
  maxLines,
}: Readonly<
  Pick<Options, "unit" | "reports" | "numDays" | "countSize"> & {
    width: number;
    maxLines: number;
  }
>): RaisedRoom {
  const numberTops = getDayColumns(numDays).flatMap(
    ({ middle, pitch }, column) => {
      const { numReports } = getDayCount({
        ...{ reports, column },
        numLanded: reports.length,
      });
      const isUnder = middle - pitch / 2 < CHART.x + width;
      const numberY = getCountY({ numReports, isComplete: true });
      return isUnder ? [numberY - FIGURE_HEIGHT * countSize] : [];
    },
  );
  return {
    ...{ text: unit, width, maxLines },
    top: Math.max(UNIT.top, CARD.bottom),
    restY: Math.min(...numberTops) - UNIT.gap,
  };
}

/**
 * The place of the unit at the upper end of the chart's axis, over the numbers
 * it belongs to. Few words stay beside the lane in which reports come down to
 * the first day. Many words reach over the next columns.
 */
export function getUnitPlaceFromReports({
  role,
  themeSize,
  ...options
}: Readonly<Options>): UnitPlace {
  const [first] = getDayColumns(options.numDays);
  const laneLeft = first.middle + LANE - CHIP.width / 2;
  const [narrow, wide] = [
    { width: laneLeft - LANE_GAP - CHART.x, maxLines: UNIT.fewLines },
    { width: UNIT.wideWidth, maxLines: UNIT.mostLines },
  ].map((size) => {
    const room = _getRoom({ ...options, ...size });
    return { room, label: getRaisedLabelFromRoom({ role, themeSize, room }) };
  });
  const { room, label } = narrow.label?.isWhole ? narrow : wide;
  const { paintedWidth = 0, y = room.restY, bottom = room.restY } = label ?? {};
  return {
    ...{ room, label },
    box: {
      left: CHART.x,
      right: CHART.x + paintedWidth,
      top: y - (label?.fontSize ?? 0),
      bottom,
    },
  };
}
