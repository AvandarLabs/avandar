import { BACKFILL_CUES } from "../backfillCues.constants";
import { LANE, TRAY } from "../backfillPlaces.constants";
import {
  getColumnBoxes,
  getDayColumns,
  getDayCount,
  getRankPlace,
  type Box,
  type Point,
} from "./dayColumns";
import { findFlightFromTray } from "./findFlightFromTray";
import {
  getLandingFramesFromMotion,
  getPaceFromCount,
  getTravelFrames,
  isFewReports,
} from "./getLandingFramesFromMotion";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Report } from "./getReportsFromInput";

/** When and how one late report comes from the tray to its day. */
export type LateReport = Report & {
  arrival: number;
  /** The middle of its chip in the tray. */
  start: Point;
  /** The frame it is picked up on. */
  pickUp: number;
  /** The frame it lies in its column on. */
  landing: number;
  /** Its way in the air, up to its place. */
  way: Point[];
  /** Whether that way starts in the tray, and not beside its column. */
  isFromTray: boolean;
};

type Options = Readonly<{
  reports: readonly Report[];
  numDays: number;
  motion: Pick<VideoMotion, "scale" | "scaleStagger">;
  /** The box of the words over the chart. */
  words: readonly Box[];
}>;

function _getTrayPlace(arrival: number): Point {
  return { x: TRAY.firstChipX + arrival * TRAY.pitch, y: TRAY.chipY };
}

/**
 * What stands in the way of a late report when it is its turn. Those that
 * still wait do not: every way leaves the tray downward.
 */
function _getObstacles({
  own,
  reports,
  numDays,
  words,
}: Readonly<
  Pick<Options, "reports" | "numDays" | "words"> & {
    own: { arrival: number; column: number };
  }
>): Box[] {
  const columns = getDayColumns(numDays).flatMap((column, index) => {
    const counted = getDayCount({
      reports,
      column: index,
      numLanded: own.arrival,
    });
    return index === own.column ? [] : getColumnBoxes({ column, ...counted });
  });
  return [...columns, ...words];
}

/**
 * All late reports in the order in which they arrive, each with its way and
 * its frames. Up to three fly from the tray to their day. A report that has no
 * clear way there, or one of many, appears beside the top of its column and
 * only takes the last step into it.
 */
export function getLateReportsFromReports({
  reports,
  numDays,
  motion,
  words,
}: Options): LateReport[] {
  const late = reports.flatMap((report) => {
    const { arrival } = report;
    return arrival === undefined ? [] : [{ ...report, arrival }];
  });
  const numLate = late.length;
  const landings = getLandingFramesFromMotion({ numLate, motion });
  const travel = getTravelFrames({ numLate, motion });
  const lastStep = motion.scale(getPaceFromCount(numLate).lastStep);
  return late.map((report) => {
    const { arrival, column, rank } = report;
    const start = _getTrayPlace(arrival);
    const end = getRankPlace({ column: getDayColumns(numDays)[column], rank });
    const flight = isFewReports(numLate)
      ? findFlightFromTray({
          start,
          end,
          obstacles: _getObstacles({
            ...{ reports, numDays, words },
            own: report,
          }),
        })
      : undefined;
    const landing = landings[arrival];
    // Two short steps never overlap: a report appears when the one before it
    // has landed, at the earliest.
    const earliest =
      arrival === 0 ? BACKFILL_CUES.firstPickUp : landings[arrival - 1];
    return {
      ...report,
      ...{ start, landing },
      pickUp: flight
        ? landing - travel
        : Math.max(landing - lastStep, earliest),
      way: flight ?? [{ x: end.x + LANE, y: end.y }, end],
      isFromTray: flight !== undefined,
    };
  });
}
