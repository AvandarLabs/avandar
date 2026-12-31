import { getValue } from "@utils/objects/getValue/getValue.ts";
import type {
  CanEqual,
  IsDiscriminatingValue,
  MembersWithValue,
  PropPath,
  PropValue,
} from "@utils/objects/hofs/PropHelpers/PropHelpers.types.ts";

/**
 * Returns a function that checks if an object's property at `path` equals
 * `value`. Use it, for example, to pick the matching rows, as in
 * `rows.filter(propEq("status", "open"))`. Comparing with a single literal
 * narrows a union to the members that hold it.
 *
 * @param path The path of the property to check.
 * @param value The value to check. TypeScript rejects one the property can
 * never hold.
 * @returns A function that returns true if the value at `path` is equal to
 * `value`
 */
export function propEq<T extends object, K extends PropPath<T>, const V>(
  path: K,
  value: V & CanEqual<V, PropValue<T, K>>,
): IsDiscriminatingValue<T, K, V> extends true
  ? (obj: T) => obj is MembersWithValue<T, K, V>
  : (obj: T) => boolean;
export function propEq(
  path: PropertyKey,
  value: unknown,
): (obj: object) => boolean {
  return (obj: object) => {
    if (String(path).includes(".")) {
      return getValue(obj, path as never) === value;
    }
    return obj[path as keyof typeof obj] === value;
  };
}
