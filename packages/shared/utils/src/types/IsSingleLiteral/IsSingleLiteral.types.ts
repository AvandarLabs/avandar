import type { IsAny, IsNever, IsUnion } from "type-fest";

/**
 * True when `T` allows exactly one value, such as `"draft"`, `3`, `true` or
 * `null`, and false for unions and for wide types such as `string`.
 *
 * Only a comparison with such a value tells both sides something: an item
 * that differs from a variable typed `string` can still be any string. Use
 * it, for example, to decide whether an equality helper may narrow.
 */
export type IsSingleLiteral<T> = true extends
  | IsAny<T>
  | IsNever<T>
  | IsUnion<T>
  ? false
  : [T] extends [boolean | null | undefined]
    ? true
    : [T] extends [string | number]
      ? // Only a wide key type makes every property of the record optional.
        Record<never, never> extends Record<T & (string | number), 1>
        ? false
        : true
      : false;
