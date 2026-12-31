import type {
  Comparable,
  ComparableKind,
} from "@utils/types/Comparable/Comparable.types.ts";

/**
 * Returns a function that checks if a value is less than the given
 * threshold. Use it, for example, to test a list, as in
 * `gaps.some(valLt(0))`.
 *
 * @param threshold The number, bigint, string or date to compare with.
 * @returns A function that takes a value of the same kind and returns true if
 * it is less than `threshold`.
 */
export function valLt<const T extends Comparable>(
  threshold: T,
): (value: ComparableKind<T>) => boolean {
  const limit: Comparable = threshold;
  return (value: Comparable) => {
    return value < limit;
  };
}
