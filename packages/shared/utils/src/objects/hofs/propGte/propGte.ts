import { getValue } from "@utils/objects/getValue/getValue.ts";
import type {
  PropPath,
  PropValue,
} from "@utils/objects/hofs/PropHelpers/PropHelpers.types.ts";
import type {
  Comparable,
  ComparableKind,
} from "@utils/types/Comparable/Comparable.types.ts";

/**
 * Returns a function that checks if an object's property at `path` is
 * greater than or equal to the given threshold. Use it, for example, to pick
 * rows, as in `rows.filter(propGte("count", 1))`.
 *
 * @param path The path of the property to check, in dot notation.
 * @param threshold The value to compare with, of the same kind as the
 * property: a number, bigint, string or date.
 * @returns A function that returns true if the value at `path` is
 * greater than or equal to `threshold`.
 */
export function propGte<T extends object, K extends PropPath<T>>(
  path: K,
  threshold: ComparableKind<PropValue<T, K>>,
): (obj: T) => boolean {
  return (obj: T) => {
    const value = String(path).includes(".")
      ? getValue(obj, path)
      : obj[path as keyof T];
    return (value as Comparable) >= threshold;
  };
}
