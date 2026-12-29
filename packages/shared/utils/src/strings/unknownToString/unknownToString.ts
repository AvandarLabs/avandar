import { formatDate } from "@utils/dates/formatDate/formatDate.ts";
import { isArray } from "@utils/guards/isArray/isArray.ts";
import { isDate } from "@utils/guards/isDate/isDate.ts";
import { isEmptyObject } from "@utils/guards/isEmptyObject/isEmptyObject.ts";
import { isPlainObject } from "@utils/guards/isPlainObject/isPlainObject.ts";
import { isValidDateValue } from "@utils/guards/isValidDateValue/isValidDateValue.ts";
import { objectEntries } from "@utils/objects/objectEntries.ts";
import { objectToPrettyString } from "@utils/objects/objectToPrettyString/objectToPrettyString.ts";
import type { UnknownObject } from "@utils/types/common.types.ts";
import type { LiteralUnion } from "type-fest";

/** Inputs accepted by unknown to string. */
export type UnknownToStringOptions = {
  /**
   * The string to display for null values.
   * @default "null"
   */
  nullString?: string;

  /**
   * The string to display for undefined values.
   * @default "undefined"
   */
  undefinedString?: string;

  /**
   * The string to display for empty strings.
   * @default "Empty text"
   */
  emptyString?: string;

  /**
   * The string to display for boolean true values.
   * @default "true"
   */
  booleanTrue?: string;

  /**
   * The string to display for boolean false values.
   * @default "false"
   */
  booleanFalse?: string;

  /**
   * The separator to use for array values.
   * @default ";"
   */
  arraySeparator?: string;

  /**
   * The string to display for empty arrays.
   * @default "[]"
   */
  emptyArrayString?: string;

  /**
   * The string to display for empty objects.
   * @default "{}"
   */
  emptyObjectString?: string;

  /**
   * The separator to use for object entries. This is ignored if we are using
   * `prettifyObject` or `jsonifyObject`.
   * @default "|"
   */
  objectEntriesSeparator?: string;

  /**
   * If true, the object will be pretty-printed, using indentation for nesting.
   * This applies to any value whose `typeof` is `'object'` (except 'null'). So,
   * for example, this applies to arrays (not just plain objects).
   *
   * @default false
   */
  prettifyObject?: boolean;

  /**
   * If true, an object will be converted to a JSON string with JSON.stringify
   * rather than iterating recursively.
   *
   * This applies to any value whose `typeof` is `'object'` (except 'null'). So,
   * for example, this applies to arrays (not just plain objects).
   *
   * If `prettifyObject` is true then `JSON.stringify` will be called with the
   * arguments `JSON.stringify(value, null, 2)` (i.e. a 2-space indent is used
   * for pretty-printing).
   *
   * @default false
   */
  jsonifyObject?: boolean;

  /**
   * If true, we test strings and numbers to see if they are valid dates,
   * before we allow them to be returned as-is. Defaults to false.
   * @default false
   */
  asDate?: boolean;

  /**
   * The format to use for dates.
   * @default "YYYY-MM-DDTHH:mm:ssZ" (ISO 8601 format)
   */
  dateFormat?: string;

  /**
   * The timezone to use for dates.
   * @default "local"
   */
  dateTimeZone?: LiteralUnion<"UTC" | "local", string>;

  /**
   * When true, numbers use `Intl.NumberFormat()` (locale-aware grouping).
   * When false, numbers use `String(value)` (plain digits, e.g. for SQL).
   * @default true
   */
  formatNumbers?: boolean;
};

function _formatCollectionToString({
  value,
  options,
}: {
  value: object;
  options: UnknownToStringOptions;
}): string | undefined {
  const {
    arraySeparator = ";",
    emptyArrayString = "[]",
    emptyObjectString = "{}",
    objectEntriesSeparator = "|",
  } = options;
  if (isArray(value)) {
    if (value.length === 0) {
      return emptyArrayString;
    }
    return value
      .map((item) => {
        return unknownToString(item, options);
      })
      .join(arraySeparator);
  }
  if (value instanceof Map) {
    const objectAsMap: Record<string, unknown> = {};
    value.forEach((entryValue, entryKey) => {
      objectAsMap[String(entryKey)] = entryValue;
    });
    return `Map<${unknownToString(objectAsMap, options)}>`;
  }
  if (value instanceof Set) {
    return `Set<${unknownToString([...value.values()], options)}>`;
  }
  if (isPlainObject(value)) {
    if (isEmptyObject(value)) {
      return emptyObjectString;
    }
    return objectEntries(value as UnknownObject)
      .map(([key, entryValue]) => {
        return `${String(key)}=${unknownToString(entryValue, options)}`;
      })
      .join(objectEntriesSeparator);
  }
  return undefined;
}

function _formatObjectToString({
  value,
  options,
}: {
  value: object;
  options: UnknownToStringOptions;
}): string {
  const { prettifyObject = false, jsonifyObject = false } = options;
  if (jsonifyObject) {
    return prettifyObject
      ? JSON.stringify(value, null, 2)
      : JSON.stringify(value);
  }
  if (prettifyObject) {
    return objectToPrettyString(value, options);
  }
  return _formatCollectionToString({ value, options }) ?? String(value);
}

/**
 * Converts an unknown value to a string.
 * @param value The value to convert.
 * @returns The string representation of the value.
 */
export function unknownToString(
  value: unknown,
  options: UnknownToStringOptions = {},
): string {
  const {
    nullString = "null",
    undefinedString = "undefined",
    emptyString = "Empty text",
    booleanTrue = "true",
    booleanFalse = "false",
    asDate = false,
    dateFormat = "YYYY-MM-DDTHH:mm:ssZ",
    dateTimeZone = "local",
    formatNumbers = true,
  } = options;

  if (value === null) {
    return nullString;
  }
  if (value === undefined) {
    return undefinedString;
  }
  if (value === "") {
    return emptyString;
  }
  if (typeof value === "boolean") {
    return value ? booleanTrue : booleanFalse;
  }
  if (typeof value === "string" && !asDate) {
    return value;
  }
  if (typeof value === "number" && !asDate) {
    return formatNumbers ? Intl.NumberFormat().format(value) : String(value);
  }
  if (isDate(value) || (asDate && isValidDateValue(value))) {
    return formatDate(value, { format: dateFormat, zone: dateTimeZone });
  }
  if (typeof value === "object") {
    return _formatObjectToString({ value, options });
  }
  return String(value);
}
