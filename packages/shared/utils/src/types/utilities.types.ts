import type {
  Brand,
  EmptyObject,
  UnknownObject,
} from "@utils/types/common.types.ts";
import type {
  KeyAsString as BroadStringKeyOf,
  ConditionalKeys,
  Simplify,
  CamelCase as StringToCamelCase,
  SnakeCase as StringToSnakeCase,
  UnionToIntersection,
  UnknownRecord,
} from "type-fest";

/**
 * A stricter version of type-fest's `StringKeyOf` that will return
 * branded strings as strings rather than the branded string wrapped
 * in a string template. So, it returns MyId instead of \`${MyId}\`.
 */
export type StringKeyOf<T> =
  BroadStringKeyOf<T> extends `${infer S extends string}`
    ? S
    : BroadStringKeyOf<T>;

/** Public type for camel case. */
export type CamelCase<
  T extends string,
  PreserveUppercase extends boolean | undefined = true,
> = StringToCamelCase<T, { preserveConsecutiveUppercase: PreserveUppercase }>;

/** Public type for snake case. */
export type SnakeCase<T extends string> = StringToSnakeCase<T>;

/**
 * Get all the entries of an object as an array of tuples that preserve the
 * mapping between key and value.
 *
 * The `-?` strips the optional modifier from the intermediate mapped type. It
 * does not change the value type: `T[K]` still includes `undefined` for an
 * optional property, which is accurate. Without it, indexing an object type
 * that has optional keys yields `| undefined` for the whole tuple, so the
 * entry cannot be destructured (`must have a '[Symbol.iterator]()' method`)
 * even though `Object.entries` never produces an undefined entry.
 */
export type Entries<T> = Array<
  {
    [K in keyof T]-?: [K, T[K]];
  }[keyof T]
>;

/** A type to remove the brand from a branded type. */
export type Unbrand<T> = T extends Brand<infer U, string> ? U : T;

/** Recursively removes all `TypeToExclude` types from a type. */
export type ExcludeDeep<T, TypeToExclude> =
  T extends Array<infer U>
    ? Array<ExcludeDeep<U, TypeToExclude>>
    : T extends ReadonlyArray<infer U>
      ? ReadonlyArray<ExcludeDeep<U, TypeToExclude>>
      : T extends Map<infer K, infer V>
        ? Map<K, ExcludeDeep<V, TypeToExclude>>
        : T extends ReadonlyMap<infer K, infer V>
          ? ReadonlyMap<K, ExcludeDeep<V, TypeToExclude>>
          : T extends Set<infer U>
            ? Set<ExcludeDeep<U, TypeToExclude>>
            : T extends ReadonlySet<infer U>
              ? ReadonlySet<ExcludeDeep<U, TypeToExclude>>
              : T extends UnknownObject
                ? {
                    [
                      K in keyof T as Exclude<T[K], TypeToExclude> extends never
                        ? never
                        : K
                    ]: ExcludeDeep<T[K], TypeToExclude>;
                  }
                : Exclude<T, TypeToExclude>;

/** Public type for swap deep. */
export type SwapDeep<T, TypeToSwap, SwapWith> =
  T extends Array<infer U>
    ? Array<SwapDeep<U, TypeToSwap, SwapWith>>
    : T extends ReadonlyArray<infer U>
      ? ReadonlyArray<SwapDeep<U, TypeToSwap, SwapWith>>
      : T extends Map<infer K, infer V>
        ? Map<K, SwapDeep<V, TypeToSwap, SwapWith>>
        : T extends ReadonlyMap<infer K, infer V>
          ? ReadonlyMap<K, SwapDeep<V, TypeToSwap, SwapWith>>
          : T extends Set<infer U>
            ? Set<SwapDeep<U, TypeToSwap, SwapWith>>
            : T extends ReadonlySet<infer U>
              ? ReadonlySet<SwapDeep<U, TypeToSwap, SwapWith>>
              : T extends UnknownObject
                ? {
                    [
                      K in keyof T as Exclude<T[K], TypeToSwap> extends never
                        ? never
                        : K
                    ]: SwapDeep<T[K], TypeToSwap, SwapWith>;
                  }
                : // check if this is correct
                  T extends TypeToSwap
                  ? Exclude<T, TypeToSwap> | SwapWith
                  : T;

/** Public type for undefined to null deep. */
export type UndefinedToNullDeep<T> = SwapDeep<T, undefined, null>;
/** Public type for null to undefined deep. */
export type NullToUndefinedDeep<T> = SwapDeep<T, null, undefined>;

/** Represents any function with inferrable parameters and return types. */
/* oxlint-disable-next-line typescript/no-explicit-any --
   Parameters are contravariant, so only `any[]` accepts every function */
export type AnyFunction = (...args: any[]) => any;

/** Represents any function with a given return type. */
/* oxlint-disable-next-line typescript/no-explicit-any --
   Parameters are contravariant, so only `any[]` accepts every function */
export type AnyFunctionWithReturn<R> = (...args: any[]) => R;

/** Represents any function with a given argument type. */
export type AnyFunctionWithArguments<Params extends unknown[]> = (
  ...args: Params
  /* oxlint-disable-next-line typescript/no-explicit-any --
     Accepts every return type; callers only `infer` its parameters */
) => any;

/** Public type for any function with signature. */
export type AnyFunctionWithSignature<Params extends unknown[], Return> = (
  ...args: Params
) => Return;

/** Gets the first parameter of a function. */
export type FirstParameter<Func extends AnyFunction> =
  Func extends AnyFunctionWithArguments<infer Args> ? Args[0] : never;

/**
 * Gets the tail parameters of a function (i.e. everything after the first
 * parameter)
 */
export type TailParameters<Func extends AnyFunction> =
  Func extends AnyFunctionWithArguments<infer Args>
    ? Args extends [unknown, ...infer Tail]
      ? Tail
      : never
    : never;

/**
 * Represents a single-parameter function that returns the same type it was
 * given.
 * (Note: this is just at the type-level. It does not mean the function
 * will return the same _value_. Just that it will return the same _type_.)
 */
export type IdentityFnType<T> = (value: T) => T;

/** Get the element type of an array or tuple. */
export type ElementOf<T> = T extends ReadonlyArray<infer U> ? U : never;

/**
 * A utility type to set the types of the properties in `KeysToSet` to be
 * non-undefined.
 *
 * If you want to set properties to be NonNullable then use type-fest's
 * `SetNonNullable` instead.
 */
export type SetDefined<
  T extends object,
  KeysToSet extends keyof T = keyof T,
> = {
  [K in keyof T]: K extends KeysToSet ? Exclude<T[K], undefined> : T[K];
};

/**
 * Replaces the types of the properties in `OriginalObject` with the types in
 * `NewTypes`. This effectively overwrites keys from `OriginalObject`, it does
 * not do an intersection.
 *
 * @param OriginalObject - The object to replace the types of.
 * @param NewTypes - The types to replace the types of `OriginalObject` with.
 * @returns A new object with the types of `OriginalObject` replaced with the
 * types of `NewTypes`.
 */
export type ReplaceTypes<
  OriginalObject extends UnknownRecord,
  NewTypes extends UnknownRecord,
> = {
  [K in keyof OriginalObject]: K extends keyof NewTypes
    ? NewTypes[K]
    : OriginalObject[K];
};

/**
 * We refer to a Registry as a hardcoded dictionary of string literals that map
 * to a value. Its primary use is to look up values, such as classes, objects,
 * or functions, using a string literal type.
 *
 * This type converts a union of string literals into a record that maps each
 * literal to `unknown`.
 */
export type Registry<StringLiteralUnion extends string> = {
  [K in StringLiteralUnion]: unknown;
};

/** Converts a record into a record of arrays of the same type. */
export type RegistryOfArrays<T extends UnknownObject> = {
  [K in keyof T]: Array<T[K]>;
};

/** Convert a union of objects into a registry, keyed by a given prop. */
export type ObjectRegistry<
  U extends object,
  KeyProp extends ConditionalKeys<U, string>,
> = Simplify<
  UnionToIntersection<
    /* oxlint-disable-next-line typescript/no-explicit-any --
       Distributes over each object in the union */
    U extends any
      ? {
          [V in U as Extract<U[KeyProp], string>]: V;
        }
      : never
  >
>;

/**
 * Merges two objects together, where its possible for either to be of type
 * EmptyObject.
 *
 * Sometimes the type `EmptyObject` can cause issues in intersections of
 * objects, so this is a safer way to merge objects if there's a chance any
 * type might be `EmptyObject`.
 */
export type MergeObjects<
  ObjA extends UnknownObject | EmptyObject,
  ObjB extends UnknownObject | EmptyObject,
> = ObjA extends EmptyObject
  ? ObjB extends EmptyObject
    ? EmptyObject
    : ObjB
  : ObjB extends EmptyObject
    ? ObjA
    : ObjA & ObjB;
