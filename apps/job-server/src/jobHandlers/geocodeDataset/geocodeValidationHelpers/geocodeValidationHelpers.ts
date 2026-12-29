import { z } from "zod";

const ISO_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(?:[Zz]|([+-])(\d{2})(?::?(\d{2}))?)$/;

/**
 * Matches canonical hyphenated UUID strings in lowercase or uppercase hex.
 *
 * Use in geocoding payload, checkpoint, and store response validators to
 * enforce UUID formatting before persistence or RPC calls.
 */
export const GEOCODE_UUID_PATTERN: RegExp =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

/**
 * Checks whether a value is a plain object whose prototype is
 * `Object.prototype` or `null`.
 *
 * Use when validating untrusted JSON payloads or RPC responses to reject
 * primitives, arrays, dates, and class instances.
 */
export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Builds a strict Zod schema that accepts only plain objects whose own keys
 * belong to the declared shape.
 *
 * Use for geocoding job payloads, checkpoints, and store responses so extra
 * keys, own `__proto__` properties, and non-plain instances are rejected.
 */
export function makeStrictPlainObjectSchema<TShape extends z.ZodRawShape>(
  shape: TShape,
): z.ZodPipe<z.ZodUnknown, z.ZodObject<TShape>> {
  const allowedKeys = new Set(Object.keys(shape));
  return z
    .unknown()
    .refine((value) => {
      if (!isPlainObject(value)) {
        return false;
      }
      return Object.keys(value).every((key) => {
        return allowedKeys.has(key);
      });
    }, "Unexpected or non-plain object")
    .pipe(z.object(shape).strict());
}

/**
 * Checks whether a string is a valid calendar ISO-8601 timestamp with an
 * explicit UTC `Z` or numeric timezone offset.
 *
 * Use in geocoding payload and store schemas to reject timezone-less strings,
 * impossible calendar dates, and out-of-range offsets.
 */
export function isValidIsoTimestamp(value: string): boolean {
  const match = ISO_TIMESTAMP_PATTERN.exec(value);
  if (match === null) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return false;
  }
  const probe = new Date(0);
  probe.setUTCFullYear(year, month - 1, day);
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return false;
  }
  if (match[7] !== undefined) {
    const offsetHour = Number(match[8]);
    const offsetMinute = match[9] === undefined ? 0 : Number(match[9]);
    if (offsetHour > 23 || offsetMinute > 59) {
      return false;
    }
  }
  return true;
}
