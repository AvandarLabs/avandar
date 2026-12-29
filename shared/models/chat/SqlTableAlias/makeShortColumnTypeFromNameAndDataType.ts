const SHORT_TYPE_BY_DATA_TYPE: Record<string, string> = {
  varchar: "text",
  text: "text",
  bigint: "int",
  integer: "int",
  int: "int",
  smallint: "int",
  tinyint: "int",
  hugeint: "int",
  double: "number",
  float: "number",
  real: "number",
  decimal: "number",
  numeric: "number",
  date: "date",
  timestamp: "timestamp",
  timestamptz: "timestamp",
  boolean: "bool",
  bool: "bool",
};

/**
 * Formats a catalog column name with an optional compact SQL type suffix (for
 * example `pickup_lat: number`) for `SqlTableAliasModule`.
 */
export function makeShortColumnTypeFromNameAndDataType(
  options: Readonly<{
    name: string;
    dataType: string;
    includeColumnTypes?: boolean;
  }>,
): string {
  if (!options.includeColumnTypes) {
    return options.name;
  }
  const normalized = options.dataType.trim().toLowerCase();
  if (normalized === "") {
    return options.name;
  }
  const baseType = normalized.replace(/\(.*\)$/, "").trim();
  const shortType = SHORT_TYPE_BY_DATA_TYPE[baseType] ?? baseType;
  return `${options.name}: ${shortType}`;
}
