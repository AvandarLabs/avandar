/**
 * Normalizes a column name for layout matching by trimming outer whitespace
 * and lowercasing while preserving characters such as leading zeros.
 */
export function toColumnNameKey(columnName: string): string {
  return columnName.trim().toLowerCase();
}
