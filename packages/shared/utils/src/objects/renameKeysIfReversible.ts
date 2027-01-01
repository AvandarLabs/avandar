import { isArray } from "@utils/guards/isArray/isArray.ts";
import { isPlainObject } from "@utils/guards/isPlainObject/isPlainObject.ts";
import { makeObjectFromEntries } from "@utils/objects/makeObjectFromEntries/makeObjectFromEntries.ts";
import type { UnknownArray, UnknownObject } from "@utils/types/common.types.ts";

/**
 * The type of a JSON value after `renameKeysIfReversible`. Only the running app
 * knows which keys have a new name, so an object keeps the types of its values
 * and loses its names. Anything that reads one by name must check it first, for
 * example with a schema.
 */
export type RenamedKeysDeep<T> = T extends UnknownArray
  ? Array<RenamedKeysDeep<T[number]>>
  : T extends UnknownObject
    ? { [key: string]: RenamedKeysDeep<T[keyof T]> }
    : T;

/**
 * Renames the keys of a JSON value at every depth, except for those that `undo`
 * would not turn back or that would collide with another key of their object.
 *
 * `camelCaseKeysIfReversible` and `snakeCaseKeysIfReversible` use it with their
 * two conversions in opposite order, so that each takes back the other.
 */
export function renameKeysIfReversible(
  value: unknown,
  options: Readonly<{
    rename: (key: string) => string;
    undo: (key: string) => string;
  }>,
): unknown {
  if (isArray(value)) {
    return value.map((item) => {
      return renameKeysIfReversible(item, options);
    });
  }
  if (!isPlainObject(value)) {
    return value;
  }
  return makeObjectFromEntries(
    Object.entries(value).map(([key, item]) => {
      const renamed = options.rename(key);
      const isReversible =
        options.undo(renamed) === key && !Object.hasOwn(value, renamed);
      return [
        isReversible ? renamed : key,
        renameKeysIfReversible(item, options),
      ] as const;
    }),
  );
}
