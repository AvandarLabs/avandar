import { unknownToString } from "@utils/strings/unknownToString/unknownToString.ts";
import type { UnknownObject } from "@utils/types/common.types.ts";
import type { SetRequired, UnionToIntersection } from "type-fest";

type ValidMatchedValues<Key> =
  | ((key: Key) => unknown)
  | string
  | number
  | boolean
  | UnknownObject;

type ValueRecord<Key extends PropertyKey> = UnionToIntersection<
  /* oxlint-disable-next-line typescript/no-explicit-any --
     Distributes over each key in the union */
  Key extends any
    ? {
        [K in Key]: ValidMatchedValues<K>;
      }
    : never
> & { _otherwise?: ValidMatchedValues<unknown> };

type MappedValue<
  Key extends PropertyKey,
  Values extends ValueRecord<Key>,
> = Key extends keyof Values
  ? Values[Key] extends (key: Key) => infer R
    ? R
    : Values[Key]
  : never;

const fallbackError = (failedKey: unknown): never => {
  throw new Error(
    `No matching value found for input: ${unknownToString(failedKey)}`,
  );
};

/**
 * Use a dictionary to match a literal and get the value that corresponds to
 * that literal.
 *
 * If the value is a function, that function will be called with the matched
 * literal. This is a helpful way to lazy evaluate values or compute values
 * that depend on the matched literal.
 */
export function matchLiteral<
  Key extends PropertyKey,
  Values extends ValueRecord<Key>,
>(
  key: Key,
  { _otherwise = fallbackError, ...values }: Values,
):
  | MappedValue<Key, Values>
  | MappedValue<"_otherwise", SetRequired<Values, "_otherwise">> {
  if (key in values) {
    /* oxlint-disable-next-line typescript/no-explicit-any --
       TypeScript cannot index the generic rest record by `key` */
    const value = (values as any)[key];
    return typeof value === "function" ? value(key) : value;
  } else {
    if (_otherwise) {
      return (
        typeof _otherwise === "function" ? _otherwise(key) : _otherwise
      ) as MappedValue<"_otherwise", SetRequired<Values, "_otherwise">>;
    } else {
      return fallbackError(key);
    }
  }
}
