import { getValue } from "@utils/objects/getValue/getValue.ts";
import type {
  PlainKnownKeys,
  PropPath,
  PropValue,
  ValidPropPath,
} from "@utils/objects/hofs/PropHelpers/PropHelpers.types.ts";

/**
 * Returns a getter function that returns the value of a property at a given
 * key path in dot notation. Use it, for example, to list one field of every
 * row, as in `rows.map(prop("id"))`.
 *
 * @param path The path of the property to get.
 * @returns A function that returns the value at the given key path.
 */
export function prop<T extends object, const K extends keyof PlainKnownKeys<T>>(
  path: K,
): (obj: T) => T[K];
export function prop<T extends object, const K extends keyof T>(
  path: K & (K extends `${string}.${string}` ? never : unknown),
): (obj: T) => T[K] | undefined;
export function prop<
  T extends object,
  K extends PropPath<T>,
  V extends PropValue<T, K>,
>(path: K & ValidPropPath<T, K>): (obj: T) => V;
export function prop(path: PropertyKey): (obj: object) => unknown {
  return (obj: object) => {
    if (String(path).includes(".")) {
      return getValue(obj, path as never);
    }
    return obj[path as keyof typeof obj];
  };
}

/*
// TODO(jpsyx): use these improved type annotations
type PropTypeError<X extends string> = {
  error: `Invalid path: ${X}`;
};
export function prop2<X extends string>(
  path: X,
): <
  T extends object,
  K extends (
    X extends ([ObjectPaths<T>] extends [never] ? keyof T : ObjectPaths<T>) ? X
  )
  : PropTypeError<X>,
  V extends K extends PropTypeError<X> ? PropTypeError<X>
  : K extends keyof T ? T[K]
  : K extends ObjectPaths<T> ? PathValue<T, K>
  : never,
>(
  obj: T,
) => V {
  return (obj: T) => {
    if (String(path).includes(".")) {
      return getValue(obj, path);
    }
    return obj[path as keyof T] as V;
  };
}

const zz = prop2("name");
const zzz = zz({ name: "Alice", age: 30 });
const x = prop2("namez")({ name: "Alice", age: 30 }); // 'Alice'

const y = [
  { name: "Alice", age: 30 },
  { name: "Bob", age: 20 },
].map(prop2("age")); // ['Alice', 'Bob']

const z = [
  { name: "Alice", age: 30 },
  { name: "Bob", age: 20 },
].map(prop2("namez")); // ['Alice', 'Bob']

*/
