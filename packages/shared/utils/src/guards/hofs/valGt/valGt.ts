import type {
  Comparable,
  ComparableKind,
} from "@utils/types/Comparable/Comparable.types.ts";

/**
 * Returns a function that checks if a value is greater than the given
 * threshold. Use it, for example, to test a list, as in
 * `versions.some(valGt(0))`.
 *
 * @param threshold The number, bigint, string or date to compare with.
 * @returns A function that takes a value of the same kind and returns true if
 * it is greater than `threshold`.
 */
export function valGt<const T extends Comparable>(
  threshold: T,
): (value: ComparableKind<T>) => boolean {
  const limit: Comparable = threshold;
  return (value: Comparable) => {
    return value > limit;
  };
}
