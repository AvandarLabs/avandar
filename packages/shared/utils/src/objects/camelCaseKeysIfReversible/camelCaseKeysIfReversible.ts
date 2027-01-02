import { renameKeysIfReversible } from "@utils/objects/renameKeysIfReversible.ts";
import { toCamelCase } from "@utils/strings/toCamelCase/toCamelCase.ts";
import { toSnakeCase } from "@utils/strings/toSnakeCase/toSnakeCase.ts";
import type { RenamedKeysDeep } from "@utils/objects/renameKeysIfReversible.ts";

/**
 * Converts the keys of a JSON value to camelCase at every depth, and keeps each
 * key that `snakeCaseKeysIfReversible` would not turn back, such as `Region 1`.
 *
 * Use it to read a JSON column that mixes the app's own names, stored in
 * snake_case, with names that people choose. Names that the app stored come
 * back as they are in the database. A stored name that is camelCase already
 * does not, because it looks like a converted one.
 */
export function camelCaseKeysIfReversible<T>(value: T): RenamedKeysDeep<T> {
  return renameKeysIfReversible(value, {
    rename: toCamelCase,
    undo: toSnakeCase,
  }) as RenamedKeysDeep<T>;
}
