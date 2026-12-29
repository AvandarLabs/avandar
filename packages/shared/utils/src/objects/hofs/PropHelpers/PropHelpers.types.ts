import type { ObjectPaths } from "@utils/objects/ObjectPaths/ObjectPaths.types.ts";
import type { IsSingleLiteral } from "@utils/types/IsSingleLiteral/IsSingleLiteral.types.ts";
import type { IsAny } from "type-fest";

declare const MISSING_PATH: unique symbol;
type MissingPath = { readonly [MISSING_PATH]: true };

type StepPropValue<T, Key> = 0 extends 1 & T
  ? // oxlint-disable-next-line typescript/no-explicit-any -- keeps `any` object
    any
  : T extends null | undefined | MissingPath
    ? MissingPath
    : T extends readonly unknown[]
      ? Key extends `${number}`
        ? T[number]
        : Key extends keyof T
          ? T[Key]
          : MissingPath
      : Key extends keyof T
        ? T[Key]
        : MissingPath;

type ResolvePropValue<T, Path> = 0 extends 1 & T
  ? // oxlint-disable-next-line typescript/no-explicit-any -- keeps `any` object
    any
  : [T] extends [never]
    ? never
    : T extends unknown
      ? Path extends `${infer Head}.${infer Rest}`
        ? ResolvePropValue<StepPropValue<T, Head>, Rest>
        : StepPropValue<T, Path>
      : never;

/**
 * The property paths a `prop*` helper accepts for `T`, in dot notation. Use it
 * for the `path` parameter of a helper that reads a property.
 */
export type PropPath<T> = [ObjectPaths<T>] extends [never]
  ? keyof T
  : ObjectPaths<T>;

/**
 * The type of the value at `Path` in `T`. Use it with `PropPath` to type what
 * a property helper returns or compares.
 */
export type PropValue<T, Path, Result = ResolvePropValue<T, Path>> =
  IsAny<Result> extends true
    ? // oxlint-disable-next-line typescript/no-explicit-any -- keeps `any` value
      any
    : [MissingPath] extends [Result]
      ? never
      : Result;

/**
 * `unknown` when a `Candidate` can equal a `Value`, else `never`. Intersect a
 * parameter with it, as in `value: V & CanEqual<V, string>`, to accept
 * what `===` accepts and reject a comparison that is always false.
 */
export type CanEqual<Candidate, Value> = [Candidate & Value] extends [never]
  ? never
  : unknown;

/**
 * The members of the union `T` whose property `Key` can be `Value`. Use it to
 * narrow a discriminated union, as in `obj is MembersWithValue<Shape, "kind",
 * "circle">`.
 */
export type MembersWithValue<T, Key, Value> = T extends unknown
  ? Key extends keyof T
    ? [Value] extends [T[Key]]
      ? T
      : never
    : never
  : never;

/**
 * True when comparing the property `Key` with `Value` splits the union `T` in
 * two: `Value` is a single literal, the matching members hold nothing else
 * there, and other members remain. Use it to decide whether `propEq` and
 * `propNotEq` return a type guard.
 */
export type IsDiscriminatingValue<
  T,
  Key,
  Value,
  Members = MembersWithValue<T, Key, Value>,
> =
  IsSingleLiteral<Value> extends true
    ? [Members] extends [never]
      ? false
      : [Exclude<T, Members>] extends [never]
        ? false
        : [Key extends keyof Members ? Members[Key] : never] extends [Value]
          ? true
          : false
    : false;
