import { z } from "zod";
import {
  MAX_ADDRESS_COLUMNS,
  MAX_ADDRESS_KEY_BYTES,
  MAX_CHAIN_LEVELS,
  MAX_CHAINS_PER_JOB,
} from "$/utils/geocoding/geocoding.constants";
import { MAX_GEOCODE_BATCH_SIZE } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import type { GeocodeLookupResult } from "$/utils/geocoding/geocodeResolution.types";
import type {
  GeocodeDatasetPayload,
  GeocodeDatasetState,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

const MAX_BATCH_ID_LENGTH = 256;
const MAX_STATE_LEVEL = MAX_CHAIN_LEVELS;
const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const TWO_LETTER_LOWERCASE_PATTERN = /^[a-z]{2}$/;
const NON_BLANK_PATTERN = /\S/;
const ISO_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(?:[Zz]|([+-])(\d{2})(?::?(\d{2}))?)$/;
const PRINTABLE_ASCII_PATTERN = /^[!-~]+$/;
const FORBIDDEN_BATCH_ID_CHARS = /[/?#\\]/;
const URI_SCHEME_PATTERN = /^[A-Za-z][A-Za-z0-9+.-]*:/;
const RESULT_TYPE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const UTF8_ENCODER = new TextEncoder();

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

function _isValidBatchId(value: string): boolean {
  return (
    value.length >= 1 &&
    value.length <= MAX_BATCH_ID_LENGTH &&
    PRINTABLE_ASCII_PATTERN.test(value) &&
    !FORBIDDEN_BATCH_ID_CHARS.test(value) &&
    !URI_SCHEME_PATTERN.test(value) &&
    !value.includes("://")
  );
}

function _hasUniqueValues(values: readonly string[]): boolean {
  return new Set(values).size === values.length;
}

function _hasUniqueCaseInsensitiveValues(values: readonly string[]): boolean {
  const seen = new Set(
    values.map((value) => {
      return value.toLowerCase();
    }),
  );
  return seen.size === values.length;
}

const UuidSchema = z.string().regex(UUID_PATTERN, "Invalid UUID");
const NonBlankStringSchema = z
  .string()
  .regex(NON_BLANK_PATTERN, "String must contain non-whitespace characters");
const IsoTimestampSchema = z
  .string()
  .refine(_isValidIsoTimestamp, "Invalid ISO-8601 timestamp with offset");

const ChainLevelSchema = _makeStrictPlainObjectSchema({
  level: z
    .number()
    .int()
    .min(0)
    .max(MAX_CHAIN_LEVELS - 1),
  text: NonBlankStringSchema,
});

const ChainSchema = _makeStrictPlainObjectSchema({
  addressKey: NonBlankStringSchema.refine((value) => {
    return UTF8_ENCODER.encode(value).byteLength <= MAX_ADDRESS_KEY_BYTES;
  }, "Address key exceeds UTF-8 byte limit"),
  addressText: NonBlankStringSchema,
  levels: z
    .array(ChainLevelSchema)
    .min(1)
    .max(MAX_CHAIN_LEVELS)
    .superRefine((levels, ctx) => {
      const isStrictlyAscending = levels.every((entry, index) => {
        return index === 0 || entry.level > levels[index - 1]!.level;
      });
      if (!isStrictlyAscending) {
        ctx.addIssue({
          code: "custom",
          message: "Chain levels must be strictly increasing",
        });
      }
      const texts = levels.map((entry) => {
        return entry.text;
      });
      if (!_hasUniqueValues(texts)) {
        ctx.addIssue({
          code: "custom",
          message: "Chain level texts must be distinct",
        });
      }
    }),
});

const PayloadSchema = _makeStrictPlainObjectSchema({
  id: UuidSchema,
  updatedAt: IsoTimestampSchema,
  datasetId: UuidSchema,
  workspaceId: UuidSchema,
  addressColumnIds: z
    .array(UuidSchema)
    .min(1)
    .max(MAX_ADDRESS_COLUMNS)
    .refine(
      _hasUniqueCaseInsensitiveValues,
      "Address column IDs must be distinct",
    ),
  countryCode: z.string().regex(TWO_LETTER_LOWERCASE_PATTERN),
  language: z.string().regex(TWO_LETTER_LOWERCASE_PATTERN),
  chains: z
    .array(ChainSchema)
    .min(1)
    .max(MAX_CHAINS_PER_JOB)
    .refine((chains) => {
      const keys = chains.map((chain) => {
        return chain.addressKey;
      });
      return _hasUniqueValues(keys);
    }, "Chain address keys must be unique"),
});

const BatchRecordSchema = _makeStrictPlainObjectSchema({
  submissionId: UuidSchema,
  batchId: z.string().refine(_isValidBatchId, "Invalid provider batch ID"),
  texts: z
    .array(NonBlankStringSchema)
    .min(1)
    .max(MAX_GEOCODE_BATCH_SIZE)
    .refine(_hasUniqueValues, "Batch texts must be unique"),
  deadlineAt: IsoTimestampSchema,
  retryUsed: z.boolean(),
});

const LookupResultSchema = _makeStrictPlainObjectSchema({
  text: NonBlankStringSchema,
  isFound: z.boolean(),
  latitude: z.number().finite().min(-90).max(90).optional(),
  longitude: z.number().finite().min(-180).max(180).optional(),
  label: z.string().optional(),
  confidence: z.number().finite().min(0).max(1).optional(),
  resultType: z.string().regex(RESULT_TYPE_PATTERN).optional(),
}).superRefine((value, ctx) => {
  const hasLat = value.latitude !== undefined;
  const hasLon = value.longitude !== undefined;
  if (value.isFound && (!hasLat || !hasLon)) {
    ctx.addIssue({
      code: "custom",
      message: "Found lookup result requires latitude and longitude",
    });
    return;
  }
  if (!value.isFound && (hasLat || hasLon)) {
    ctx.addIssue({
      code: "custom",
      message: "Not-found lookup result must not include coordinates",
    });
  }
});

const StateEnvelopeSchema = _makeStrictPlainObjectSchema({
  level: z.number().int().min(0).max(MAX_STATE_LEVEL),
  batches: z.array(BatchRecordSchema).superRefine((batches, ctx) => {
    const submissionIds = batches.map((batch) => {
      return batch.submissionId;
    });
    if (!_hasUniqueCaseInsensitiveValues(submissionIds)) {
      ctx.addIssue({
        code: "custom",
        message: "Batch submission IDs must be unique",
      });
    }
    const batchIds = batches.map((batch) => {
      return batch.batchId;
    });
    if (!_hasUniqueValues(batchIds)) {
      ctx.addIssue({
        code: "custom",
        message: "Provider batch IDs must be unique",
      });
    }
  }),
  resultsByText: z
    .unknown()
    .refine(_isPlainObject, "resultsByText must be a plain object"),
});

function _parseResultsByText(
  rawResults: Readonly<Record<string, unknown>>,
): Record<string, GeocodeLookupResult> {
  const resultsByText: Record<string, GeocodeLookupResult> = {};
  Object.entries(rawResults).forEach(([key, rawValue]) => {
    const parsed = LookupResultSchema.parse(rawValue);
    if (parsed.text !== key) {
      throw new z.ZodError([
        {
          code: "custom",
          path: ["resultsByText", key, "text"],
          message: "Lookup result text must match its map key",
        },
      ]);
    }
    const normalized: GeocodeLookupResult = {
      text: parsed.text,
      isFound: parsed.isFound,
      latitude: parsed.latitude,
      longitude: parsed.longitude,
      label: parsed.label,
      confidence: parsed.confidence,
      resultType: parsed.resultType,
    };
    Object.defineProperty(resultsByText, key, {
      value: normalized,
      enumerable: true,
      writable: true,
      configurable: true,
    });
  });
  return resultsByText;
}

function _parseState(raw: unknown): GeocodeDatasetState {
  if (!_isPlainObject(raw)) {
    throw new z.ZodError([
      {
        code: "custom",
        path: [],
        message: "State must be a plain object",
      },
    ]);
  }
  if (Object.keys(raw).length === 0) {
    return {
      level: 0,
      batches: [],
      resultsByText: {},
    };
  }
  const envelope = StateEnvelopeSchema.parse(raw);
  return {
    level: envelope.level,
    batches: envelope.batches,
    resultsByText: _parseResultsByText(envelope.resultsByText),
  };
}

/**
 * Synchronous validators for the private payload and checkpoint state of
 * `geocode_dataset` background jobs.
 *
 * Used by the dataset geocoding job handler during run preparation so
 * malformed payloads or checkpoints fail closed before any provider I/O.
 */
export const GeocodeDatasetJobParsers = {
  /** Validates and decodes a raw `geocode_dataset` payload snapshot. */
  parsePayload: (raw: unknown): GeocodeDatasetPayload => {
    return PayloadSchema.parse(raw);
  },

  /** Validates and decodes a raw `geocode_dataset` checkpoint state. */
  parseState: _parseState,
};
