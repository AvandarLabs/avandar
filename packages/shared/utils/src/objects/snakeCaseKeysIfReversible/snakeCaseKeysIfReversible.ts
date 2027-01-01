import { renameKeysIfReversible } from "@utils/objects/renameKeysIfReversible/renameKeysIfReversible.ts";
import { toCamelCase } from "@utils/strings/toCamelCase/toCamelCase.ts";
import { toSnakeCase } from "@utils/strings/toSnakeCase/toSnakeCase.ts";

/**
 * Converts the keys of a JSON value to snake_case at every depth, and keeps
 * each key that `camelCaseKeysIfReversible` would not turn back, such as
 * `Region 1`.
 *
 * Use it to store a JSON column that mixes the app's own names with names that
 * people choose, for example the settings of a page with charts.
 */
export function snakeCaseKeysIfReversible<T>(value: T): T {
  return renameKeysIfReversible(value, {
    rename: toSnakeCase,
    undo: toCamelCase,
  }) as T;
}
