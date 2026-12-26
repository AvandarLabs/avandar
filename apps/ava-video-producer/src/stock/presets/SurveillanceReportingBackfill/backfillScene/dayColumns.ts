import { propEq } from "@avandar/utils";
import { CHART, CHIP, COUNT } from "../backfillPlaces.constants";
import type { Report } from "./getReportsFromInput";

/** A place on the stage. */
export type Point = { x: number; y: number };

/** An axis-aligned box on the stage. */
export type Box = { left: number; top: number; right: number; bottom: number };

/** One day's share of the axis. */
export type DayColumn = { middle: number; pitch: number };

/** The columns of a chart with this many days, from left to right. */
export function getDayColumns(numDays: number): DayColumn[] {
  const pitch = CHART.width / numDays;
  return Array.from({ length: numDays }, (_, column) => {
    return { pitch, middle: CHART.x + (column + 0.5) * pitch };
  });
}

/** The bar of a day that has this many reports. */
export function getBarFromCount({
  column: { middle, pitch },
  numReports,
}: Readonly<{ column: DayColumn; numReports: number }>): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const width = pitch - 2 * CHART.barInset;
  const height = numReports * CHART.unit;
  return { x: middle - width / 2, y: CHART.floor - height, width, height };
}

/** The middle of the chip that lies at a rank in a day's column. */
export function getRankPlace({
  column: { middle },
  rank,
}: Readonly<{ column: DayColumn; rank: number }>): Point {
  return { x: middle, y: CHART.floor - (rank + 0.5) * CHART.unit };
}

/**
 * The baseline of the number over a column. It leaves the next place free as
 * long as a report is still to come, so that nothing passes over it. The last
 * report then fills the gap under the number.
 */
export function getCountY({
  numReports,
  isComplete,
}: Readonly<{ numReports: number; isComplete: boolean }>): number {
  const numPlaces = isComplete ? numReports : numReports + 1;
  return CHART.floor - numPlaces * CHART.unit - COUNT.gap;
}

/** What one day's column and its number take at a count, at the most. */
export function getColumnBoxes({
  column,
  ...counted
}: Readonly<{
  column: DayColumn;
  numReports: number;
  isComplete: boolean;
}>): Box[] {
  const bar = getBarFromCount({ column, numReports: counted.numReports });
  const countY = getCountY(counted);
  const reach = COUNT.width / 2;
  return [
    {
      left: bar.x,
      right: bar.x + bar.width,
      top: bar.y,
      bottom: CHART.floor,
    },
    {
      left: column.middle - reach,
      right: column.middle + reach,
      top: countY - COUNT.mostHeight,
      bottom: countY,
    },
  ];
}

/** The box around a chip whose middle is at a place. */
export function getChipBox({ x, y }: Point): Box {
  return {
    left: x - CHIP.width / 2,
    right: x + CHIP.width / 2,
    top: y - CHIP.height / 2,
    bottom: y + CHIP.height / 2,
  };
}

/** How many reports a day has when so many of the late ones have landed. */
export function getDayCount({
  reports,
  column,
  numLanded,
}: Readonly<{
  reports: readonly Report[];
  column: number;
  numLanded: number;
}>): { numReports: number; isComplete: boolean } {
  const own = reports.filter(propEq("column", column));
  const numReports = own.filter(({ arrival }) => {
    return arrival === undefined || arrival < numLanded;
  }).length;
  return { numReports, isComplete: numReports === own.length };
}
