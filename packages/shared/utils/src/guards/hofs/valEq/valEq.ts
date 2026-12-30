import type { IsSingleLiteral } from "@utils/types/IsSingleLiteral/IsSingleLiteral.types.ts";

/**
 * Returns a function that checks if a value is equal to the given value. Use
 * it, for example, to test a list, as in `statuses.some(valEq("open"))`.
 * Comparing with a single literal narrows the checked value to it.
 *
 * @param value - The value to check.
 * @returns A function that checks if a value is equal to a given value.
 */
export function valEq<const V>(
  value: V,
): IsSingleLiteral<V> extends true
  ? (v: unknown) => v is V
  : (v: unknown) => boolean;
export function valEq(value: unknown): (v: unknown) => boolean {
  return (v: unknown) => {
    return v === value;
  };
}
