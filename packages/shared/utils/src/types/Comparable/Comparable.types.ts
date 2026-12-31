/**
 * A value that `>` and `<` put in a dependable order: numbers, bigints and
 * dates by size, strings by UTF-16 code unit. Use it, for example, to
 * constrain the threshold of a comparison helper such as `valGt`.
 */
export type Comparable = number | bigint | string | Date;

/**
 * Widens a comparable type to the whole kind it belongs to, so a threshold of
 * `0` accepts any number but no string. `never` when `T` mixes kinds or may be
 * null or undefined. Use it, for example, to type the value a comparison
 * helper checks.
 */
export type ComparableKind<T> = 0 extends 1 & T
  ? Comparable
  : [T] extends [never]
    ? never
    : [T] extends [number]
      ? number
      : [T] extends [string]
        ? string
        : [T] extends [bigint]
          ? bigint
          : [T] extends [Date]
            ? Date
            : never;
