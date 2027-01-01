import { z } from "zod";
import { MAX_GEOCODE_TEXT_BYTES } from "$/utils/geocoding/geocoding.constants";

const ISO_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(?:[Zz]|([+-])(\d{2})(?::?(\d{2}))?)$/;
const PRINTABLE_ASCII_PATTERN = /^[!-~]+$/;
const FORBIDDEN_BATCH_ID_CHARS = /[/?#\\]/;
const URI_SCHEME_PATTERN = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const ASCII_NON_BLANK_PATTERN = /[^\t\n\v\f\r ]/;
const UTF8_ENCODER = new TextEncoder();

const MAX_GEOCODE_BATCH_ID_LENGTH = 256;

const GEOCODE_UUID_PATTERN: RegExp =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

function _isValidGeocodeBatchId(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 1 &&
    value.length <= MAX_GEOCODE_BATCH_ID_LENGTH &&
    PRINTABLE_ASCII_PATTERN.test(value) &&
    !FORBIDDEN_BATCH_ID_CHARS.test(value) &&
    !URI_SCHEME_PATTERN.test(value) &&
    !value.includes("://")
  );
}

function _isNonBlankGeocodeText(value: string): boolean {
  return ASCII_NON_BLANK_PATTERN.test(value);
}

function _isWithinGeocodeTextByteLimit(value: string): boolean {
  return UTF8_ENCODER.encode(value).byteLength <= MAX_GEOCODE_TEXT_BYTES;
}

function _isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function _makeStrictPlainObjectSchema<TShape extends z.ZodRawShape>(
  shape: TShape,
): z.ZodPipe<z.ZodUnknown, z.ZodObject<TShape>> {
  const allowedKeys = new Set(Object.keys(shape));
  return z
    .unknown()
    .refine((value) => {
      if (!_isPlainObject(value)) {
        return false;
      }
      return Object.keys(value).every((key) => {
        return allowedKeys.has(key);
      });
    }, "Unexpected or non-plain object")
    .pipe(z.object(shape).strict());
}

function _isValidIsoTimestamp(value: string): boolean {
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

/**
 * Validates untrusted geocoding inputs at the provider, job payload,
 * and store boundaries.
 */
export const GeocodeInputValidation = {
  /**
   * Maximum character length allowed for an opaque provider batch identifier.
   *
   * Matches the `geocoding_submissions__provider_batch_id_valid` check
   * constraint and `geocoding_submissions__settle_locked` guard in PostgreSQL.
   */
  MAX_GEOCODE_BATCH_ID_LENGTH,
  /**
   * Matches canonical hyphenated UUID strings in lowercase or uppercase hex.
   *
   * Use in geocoding payload, checkpoint, and store response validators to
   * enforce UUID formatting before persistence or RPC calls.
   */
  GEOCODE_UUID_PATTERN,
  /**
   * Checks whether a value is a bounded opaque printable ASCII provider batch
   * identifier with no whitespace, URI scheme, or path, query, fragment, or
   * backslash delimiters.
   *
   * Use across geocoding job parsers, store response validators, provider
   * adapters, dispatch settlement, and batch polling to keep token validation
   * aligned with PostgreSQL.
   */
  isValidGeocodeBatchId: _isValidGeocodeBatchId,
  /**
   * Checks whether a string contains at least one character outside ASCII
   * whitespace (`\t`, `\n`, `\v`, `\f`, `\r`, space), treating non-ASCII
   * code points such as U+00A0 as non-blank.
   *
   * Use across geocoding parsers, provider adapters, and batch polling:
   * this matches PostgreSQL `[^\x09-\x0d\x20]` on lookup-only
   * `levels[*].text` and stays a superset of PostgreSQL `[^[:space:]]` on
   * stored `addressKey` and `addressText` so SQL-admitted values such as
   * U+00A0 are never re-rejected by the worker.
   */
  isNonBlankGeocodeText: _isNonBlankGeocodeText,
  /**
   * Checks whether a string fits within `MAX_GEOCODE_TEXT_BYTES` UTF-8 bytes.
   *
   * Use across geocoding job parsers and provider adapters to reject oversized
   * `addressText` and lookup texts before reservation or dispatch.
   */
  isWithinGeocodeTextByteLimit: _isWithinGeocodeTextByteLimit,
  /**
   * Checks whether a value is a plain object whose prototype is
   * `Object.prototype` or `null`.
   *
   * Use when validating untrusted JSON payloads or RPC responses to reject
   * primitives, arrays, dates, and class instances.
   */
  isPlainObject: _isPlainObject,
  /**
   * Builds a strict Zod schema that accepts only plain objects whose own keys
   * belong to the declared shape.
   *
   * Use for geocoding job payloads, checkpoints, and store responses so extra
   * keys, own `__proto__` properties, and non-plain instances are rejected.
   */
  makeStrictPlainObjectSchema: _makeStrictPlainObjectSchema,
  /**
   * Checks whether a string is a valid calendar ISO-8601 timestamp with an
   * explicit UTC `Z` or numeric timezone offset.
   *
   * Use in geocoding payload and store schemas to reject timezone-less strings,
   * impossible calendar dates, and out-of-range offsets.
   */
  isValidIsoTimestamp: _isValidIsoTimestamp,
};
