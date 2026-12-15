/** This file contains utility types to test typescript types. */

// re-export these for easier importing from this file
export type { And, IsEqual } from "type-fest";

/**
 * A type that can be used in type tests to assert a type is true.
 *
 * Example usage:
 *
 * import { IsEqual } from "type-fest";
 * type Tests = [
 *   Expect<IsEqual<A, B>>,
 * ];
 */
export type Expect<T extends true> = T;

/** Checks at compile time whether a type is an array or tuple. */
export type IsArray<T> = T extends readonly unknown[] ? true : false;

/** Asserts at compile time that the supplied boolean type is false. */
// oxlint-disable-next-line typescript/ban-ts-comment
// @ts-ignore
export type Not<T extends false> = true;
