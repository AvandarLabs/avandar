import type { ObjectPaths } from "@utils/objects/ObjectPaths/ObjectPaths.types.ts";
import type { IsSingleLiteral } from "@utils/types/IsSingleLiteral/IsSingleLiteral.types.ts";
import type { IsAny, Primitive } from "type-fest";

declare const MISSING_PATH: unique symbol;
type MissingPath = { readonly [MISSING_PATH]: true };
type ResolvedProp<Value> = { readonly value: Value };

declare const UNCHECKED_KEY: unique symbol;
/** Marks a path that crosses an array index or index-signature key. */
type UncheckedKey = { readonly [UNCHECKED_KEY]: true };

type IsBroadKey<K> = string extends K
  ? true
  : number extends K
    ? true
    : symbol extends K
      ? true
      : [K] extends [string | number]
        ? Record<never, never> extends Record<K & (string | number), 1>
          ? true
          : false
        : false;

/**
 * The subset of `T` keeping only explicitly declared keys and omitting broad
 * index signatures. Use it to separate guaranteed keys from unchecked lookups.
 */
export type KnownKeys<T> = {
  [K in keyof T as IsBroadKey<K> extends true ? never : K]: T[K];
};

/**
 * Explicitly declared dot-free keys of `T`, excluding broad index signatures
 * and own keys containing dots. Use it for plain top-level `prop` reads.
 */
export type PlainKnownKeys<T> = {
  [
    K in keyof T as IsBroadKey<K> extends true
      ? never
      : K extends `${string}.${string}`
        ? never
        : K
  ]: T[K];
};

type StepPropValue<T, Key> = 0 extends 1 & T
  ? // oxlint-disable-next-line typescript/no-explicit-any -- keeps `any` object
    ResolvedProp<any>
  : T extends null | undefined | MissingPath
    ? MissingPath
    : T extends readonly unknown[]
      ? Key extends `${number}`
        ? Key extends keyof KnownKeys<T>
          ? ResolvedProp<T[Key]>
          : ResolvedProp<T[number]> | UncheckedKey
        : Key extends keyof KnownKeys<T>
          ? ResolvedProp<T[Key]>
          : Key extends keyof T
            ? ResolvedProp<T[Key]> | UncheckedKey
            : MissingPath
      : Key extends keyof KnownKeys<T>
        ? ResolvedProp<T[Key]>
        : Key extends keyof T
          ? ResolvedProp<T[Key]> | UncheckedKey
          : MissingPath;

type ResolveStep<Step, Rest> = Step extends UncheckedKey
  ? UncheckedKey
  : Step extends ResolvedProp<infer Next>
    ? ResolvePropValue<Next, Rest>
    : MissingPath;

type ResolvePropValue<T, Path> = 0 extends 1 & T
  ? // oxlint-disable-next-line typescript/no-explicit-any -- keeps `any` object
    ResolvedProp<any>
  : [T] extends [never]
    ? never
    : T extends unknown
      ? Path extends `${infer Head}.${infer Rest}`
        ? ResolveStep<StepPropValue<T, Head>, Rest>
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
export type PropValue<T, Path, Result = ResolvePropValue<T, Path>> = [
  MissingPath,
] extends [Result]
  ? never
  : Result extends ResolvedProp<infer Value>
    ? IsAny<Value> extends true
      ? // oxlint-disable-next-line typescript/no-explicit-any -- keeps `any`
        any
      : Value
    : Result extends UncheckedKey
      ? undefined
      : never;

/**
 * `unknown` when every step of `Path` exists in `T`, else `never`. Intersect a
 * path parameter with it, as in `path: K & ValidPropPath<T, K>`, to reject a
 * path that crosses an optional value or a key only some members have.
 */
export type ValidPropPath<T, Path> = [MissingPath] extends [
  ResolvePropValue<T, Path>,
]
  ? never
  : unknown;

/**
 * `unknown` when a `Candidate` can equal a `Value`, else `never`. Intersect a
 * parameter with it, as in `value: V & CanEqual<V, string>`, to accept
 * what `===` accepts and reject a comparison that is always false.
 */
export type CanEqual<Candidate, Value> = [Candidate & Value] extends [never]
  ? never
  : unknown;

type SamePrimitiveKind<A, B> = [A] extends [string]
  ? [B] extends [string]
    ? true
    : false
  : [A] extends [number]
    ? [B] extends [number]
      ? true
      : false
    : [A] extends [bigint]
      ? [B] extends [bigint]
        ? true
        : false
      : [A] extends [boolean]
        ? [B] extends [boolean]
          ? true
          : false
        : false;

/** True when a primitive is compared with an object that is not a brand. */
type IsPrimitiveAgainstObject<P, Value> = [Value] extends [Primitive]
  ? [P] extends [Primitive]
    ? false
    : [P] extends [object]
      ? true
      : false
  : false;

type CanOverlap<P, Value> = true extends (
  P extends unknown
    ? IsAny<P> extends true
      ? true
      : [P] extends [never]
        ? false
        : [Value] extends [P]
          ? true
          : [P] extends [Value]
            ? true
            : [Value & P] extends [never]
              ? SamePrimitiveKind<P, Value> extends true
                ? [P] extends [string | number | bigint | boolean]
                  ? [Value] extends [string | number | bigint | boolean]
                    ? `${P}` extends `${Value}`
                      ? true
                      : `${Value}` extends `${P}`
                        ? true
                        : false
                    : false
                  : false
                : false
              : IsPrimitiveAgainstObject<P, Value> extends true
                ? false
                : true
    : never
)
  ? true
  : false;

type HasAnyProp<T, Key> = true extends (
  T extends unknown
    ? Key extends keyof T
      ? IsAny<PropValue<T, Key>>
      : false
    : never
)
  ? true
  : false;

type IsExactValue<P, Value> =
  IsAny<P> extends true
    ? false
    : [P] extends [never]
      ? false
      : [P] extends [Value]
        ? true
        : false;

/**
 * The members of the union `T` whose property `Key` can be `Value`. Use it to
 * narrow a discriminated union, as in `obj is MembersWithValue<Shape, "kind",
 * "circle">`.
 */
export type MembersWithValue<T, Key, Value> = T extends unknown
  ? Key extends keyof T
    ? CanOverlap<PropValue<T, Key>, Value> extends true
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
    ? [Key] extends [`${string}.${string}`]
      ? false
      : Key extends keyof T
        ? HasAnyProp<T, Key> extends true
          ? false
          : [Members] extends [never]
            ? false
            : [Exclude<T, Members>] extends [never]
              ? false
              : (
                    Members extends unknown
                      ? Key extends keyof Members
                        ? IsExactValue<PropValue<Members, Key>, Value>
                        : false
                      : never
                  ) extends true
                ? true
                : false
        : false
    : false;
