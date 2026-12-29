import { getFiniteNumberFromValue } from "@avandar/utils";

/**
 * The finite number in a query-result cell: a number, a bigint, or numeric
 * text. Undefined for anything else. Use it wherever a chart reads a cell as
 * a number, for example to find an axis's range.
 */
export function getFiniteNumberFromCell(cell: unknown): number | undefined {
  return getFiniteNumberFromValue(
    typeof cell === "bigint" ? Number(cell) : cell,
  );
}
