import type { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ComponentProps } from "react";

/** A place on the stage. */
export type PlannerPoint = { x: number; y: number };

/** A card's place on the stage. */
export type PlannerBox = Pick<
  ComponentProps<typeof SteadyRect>,
  "x" | "y" | "width" | "height"
>;

/** One cell of the calendar, by its place in the days and in the bands. */
type Cell = { column: number; row: number };

type Calendar = Pick<Input, "days" | "timeBands">;

/** The board with the lane and, under it, the cells. */
export const PLANNER = {
  /** The left edge of the first day. */
  left: 170,
  /** The width of all days. */
  width: 704,
  /** The top of the lane that the visit is carried along. */
  laneTop: 132,
  /** The bottom of the last band. */
  bottom: 531,
  /** The height that arms reach along, over anything in the lane. */
  armY: 139,
  /** From the top of the lane to a card in it, for an arm and a hand. */
  headroom: 22,
} as const;

/** The tab on top of the visit that it is held by. */
export const TAB = {
  /** Its width, room for two hands side by side. */
  width: 28,
  /** Its height. */
  height: 8,
  /** From the top of the visit's card up to the middle of the tab. */
  rise: 5,
} as const;

/** From the edge of a cell to a card, and half as far between two cards. */
const INSET = 3;
/** What a cell's height has beyond the card of a visit: a tab and two gaps. */
const OVER_CARD = 15;
/** Wide enough for every name, and no wider where days have more room. */
const WIDEST_VISIT = 132;
/** The right edge of the visit before anyone has moved it. */
const VISIT_RIGHT = 924;

/** The height of a band. The lane is as high as a visit, a hand and an arm. */
function _getRowHeight({ timeBands }: Calendar): number {
  const { laneTop, bottom, headroom } = PLANNER;
  const spare = headroom + 4 - OVER_CARD;
  return (bottom - laneTop - spare) / (timeBands.length + 1);
}

function _getCellBox({
  calendar,
  cell: { column, row },
}: Readonly<{ calendar: Calendar; cell: Cell }>): PlannerBox {
  const width = PLANNER.width / calendar.days.length;
  const height = _getRowHeight(calendar);
  return {
    x: PLANNER.left + column * width,
    y: PLANNER.bottom - (calendar.timeBands.length - row) * height,
    width,
    height,
  };
}

function _getVisitWidth({ days }: Calendar): number {
  return Math.min(PLANNER.width / days.length / 2 - 2 * INSET, WIDEST_VISIT);
}

function _getVisitBox({
  calendar,
  cell,
}: Readonly<{ calendar: Calendar; cell: Cell }>): PlannerBox {
  const { x, y, width, height } = _getCellBox({ calendar, cell });
  const visitWidth = _getVisitWidth(calendar);
  return {
    x: x + width - INSET - visitWidth,
    y: y + OVER_CARD - INSET,
    width: visitWidth,
    height: height - OVER_CARD,
  };
}

function _getTakenBox({
  calendar,
  cell,
}: Readonly<{ calendar: Calendar; cell: Cell }>): PlannerBox {
  const { x, y, width, height } = _getCellBox({ calendar, cell });
  return {
    x: x + INSET,
    y: y + INSET,
    width: width - _getVisitWidth(calendar) - 4 * INSET,
    height: height - 2 * INSET,
  };
}

function _getWaitingBox(calendar: Calendar): PlannerBox {
  const width = _getVisitWidth(calendar);
  return {
    x: VISIT_RIGHT - width,
    y: PLANNER.laneTop + PLANNER.headroom,
    width,
    height: _getRowHeight(calendar) - OVER_CARD,
  };
}

function _getCell({
  calendar,
  dayId,
  bandId,
}: Readonly<{ calendar: Calendar; dayId: string; bandId: string }>): Cell {
  return {
    column: calendar.days.findIndex(({ id }) => {
      return id === dayId;
    }),
    row: calendar.timeBands.findIndex(({ id }) => {
      return id === bandId;
    }),
  };
}

/**
 * Where everything in a calendar of this size stands. Each cell has room for a
 * commitment on its left and for the visit on its right. So under every day
 * there is a way for the visit that no commitment ever stands in.
 */
export const PlannerPlaces = {
  /** A day and a band by their IDs. */
  getCell: _getCell,
  /** The whole of a cell. */
  getCellBox: _getCellBox,
  /** The place of a commitment that stays, on the left of its cell. */
  getTakenBox: _getTakenBox,
  /** The place of the visit, on the right of a cell. */
  getVisitBox: _getVisitBox,
  /** The place of the visit beside the calendar, before anyone moves it. */
  getWaitingBox: _getWaitingBox,
} as const;
