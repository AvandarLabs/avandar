import type { IsSingleLiteral } from "@utils/types/IsSingleLiteral/IsSingleLiteral.types.ts";

/**
 * Returns a function that checks if a value is not equal to the given value.
 * Use it, for example, to drop blanks, as in `lines.filter(valNotEq(""))`.
 * Comparing with a single literal removes it from the checked value's type.
 *
 * @param value - The value to check.
 * @returns A function that checks if a value is not equal to a given value.
 */
export function valNotEq<const V>(
  value: V,
): IsSingleLiteral<V> extends true
  ? <T>(v: T) => v is Exclude<T, V>
  : (v: unknown) => boolean;
export function valNotEq(value: unknown): (v: unknown) => boolean {
  return (v: unknown) => {
    return v !== value;
  };
}
