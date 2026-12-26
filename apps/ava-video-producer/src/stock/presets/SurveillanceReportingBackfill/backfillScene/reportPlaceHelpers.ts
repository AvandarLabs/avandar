import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { getRoutePointFromProgress } from "../../../primitives/RoutePath/getRoutePointFromProgress";
import type { Point } from "./dayColumnHelpers";
import type { LateReport } from "./getLateReportsFromReports";

/** The shared route helper takes places as shares of the stage's width. */
const STAGE_WIDTH = 960;

/** Whether a late report still lies in the tray on a frame. */
export function isInTray({
  report: { pickUp, isFromTray },
  frame,
}: Readonly<{ report: LateReport; frame: number }>): boolean {
  // On its first frame a report that flies is still where it was picked up.
  return isFromTray ? frame <= pickUp : frame < pickUp;
}

/** The middle of a late report's chip on a frame. */
export function getReportPlaceFromFrame({
  report,
  frame,
  easing,
}: Readonly<{
  report: LateReport;
  frame: number;
  easing: (progress: number) => number;
}>): Point {
  const { start, way, pickUp, landing } = report;
  if (isInTray({ report, frame })) {
    return start;
  }
  if (frame >= landing) {
    return way[way.length - 1];
  }
  const { x, y } = getRoutePointFromProgress({
    points: way.map((point) => {
      return { x: point.x / STAGE_WIDTH, y: point.y / STAGE_WIDTH };
    }),
    progress: getSteadyProgress({ frame, from: pickUp, to: landing, easing }),
  });
  return { x: x * STAGE_WIDTH, y: y * STAGE_WIDTH };
}
