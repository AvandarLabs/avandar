/**
 * Freezes a value and everything in it, and returns it. Use it before a value
 * is shared by several callers, for example out of a cache, so that a caller
 * that changes it fails instead of changing what the others read.
 */
export function freezeDeep<Value>(value: Value): Value {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freezeDeep);
  }
  return value;
}
