/** JSON writes these numbers as null. */
function _nameNumber(_field: string, value: unknown): unknown {
  return typeof value === "number" && !Number.isFinite(value)
    ? { notFinite: String(value) }
    : value;
}

/**
 * A key that equal plain data shares, for a cache of pure calculations. Unlike
 * plain JSON it tells an endless room (`Infinity`) from a missing value.
 * Functions are left out, so key those by the object that holds them.
 */
export function getContentKey(content: unknown): string {
  const key = JSON.stringify(content);
  // Naming numbers is slow, and hardly any content needs it.
  return key.includes("null") ? JSON.stringify(content, _nameNumber) : key;
}
