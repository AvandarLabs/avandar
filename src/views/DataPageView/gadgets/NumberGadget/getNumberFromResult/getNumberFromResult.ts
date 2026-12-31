import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";

function _parseNumericValue(value: unknown): number | string | undefined {
  if (typeof value === "bigint") {
    const number = Number(value);
    return Number.isSafeInteger(number) ? number : value.toString();
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const text = value.trim();
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) {
      return undefined;
    }
    const number = Number(text);
    if (!Number.isFinite(number)) {
      return text;
    }
    if (number === 0 && /[1-9]/.test(text.split(/[eE]/)[0]!)) {
      return text;
    }
    if (Number.isInteger(number) && !Number.isSafeInteger(number)) {
      return text;
    }
    return number;
  }
  return undefined;
}

/**
 * Reads one numeric value from the first result row without rounding large
 * integers.
 */
export function getNumberFromResult(
  result: QueryResult.T,
  valueColumn?: string,
): number | string | undefined {
  const row = result.data[0];
  if (!row) {
    return undefined;
  }
  const values =
    valueColumn === undefined ? Object.values(row) : [row[valueColumn]];
  const parsed = values.find((value) => {
    return _parseNumericValue(value) !== undefined;
  });
  return _parseNumericValue(parsed);
}
