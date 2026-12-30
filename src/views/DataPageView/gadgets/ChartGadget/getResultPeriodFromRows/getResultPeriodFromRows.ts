import type { UnknownObject } from "@avandar/utils";

/** Finds the first and last valid values of the first date column. */
export function getResultPeriodFromRows({
  rows,
  dateColumns,
}: Readonly<{
  rows: readonly UnknownObject[];
  dateColumns: ReadonlySet<string>;
}>): { first: string; last: string } | undefined {
  const column = dateColumns.values().next().value;
  if (column === undefined) {
    return undefined;
  }
  const dates = rows
    .map((row) => {
      return row[column];
    })
    .flatMap((value) => {
      if (typeof value === "string" && Number.isFinite(Date.parse(value))) {
        return [value];
      }
      if (
        typeof value === "number" &&
        Number.isFinite(new Date(value).getTime())
      ) {
        return [new Date(value).toISOString()];
      }
      return [];
    })
    .sort((a, b) => {
      return Date.parse(a) - Date.parse(b);
    });
  const first = dates[0];
  const last = dates.at(-1);
  return first === undefined || last === undefined
    ? undefined
    : { first, last };
}
