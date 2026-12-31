import type { UnknownObject } from "@avandar/utils";

/**
 * Keeps the first groups in result order, including every row in each group.
 */
export function cutToTopGroups({
  rows,
  groupColumn,
  count,
}: Readonly<{
  rows: readonly UnknownObject[];
  groupColumn: string | undefined;
  count: number | undefined;
}>): { rows: readonly UnknownObject[]; shown: number; total: number } {
  if (groupColumn === undefined) {
    return { rows, shown: 0, total: 0 };
  }
  const groups = [
    ...new Set(
      rows.map((row) => {
        return row[groupColumn];
      }),
    ),
  ];
  const shown =
    count === undefined
      ? groups.length
      : Math.min(groups.length, Math.max(0, Math.floor(count)));
  const selected = new Set(groups.slice(0, shown));
  return {
    rows:
      shown === groups.length
        ? rows
        : rows.filter((row) => {
            return selected.has(row[groupColumn]);
          }),
    shown,
    total: groups.length,
  };
}
