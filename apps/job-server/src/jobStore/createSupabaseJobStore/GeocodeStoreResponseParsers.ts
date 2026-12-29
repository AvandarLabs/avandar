import { z } from "zod";
import { MAX_GEOCODE_BATCH_SIZE } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import { createGeocodeStoreError } from "@job-server/jobStore/createSupabaseJobStore/geocodeStoreRpcHelpers";
import type {
  GeocodeSettlementOutcome,
  GeocodeStoreAuthorizeOutcome,
  GeocodeStoreClaimReadRetryOutcome,
  GeocodeStoreInspectOutcome,
  GeocodeStoreReserveOutcome,
  GeocodeStoreSettleOutcome,
  GeocodeStoreUpsertOutcome,
  GeocodeSubmissionRecord,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJob.types";

const MAX_BATCH_ID_LENGTH = 256;
const UUID_PATTERN =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const ISO_TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.\d{1,6})?(?:[Zz]|([+-])(\d{2})(?::?(\d{2}))?)$/;
const PRINTABLE_ASCII_PATTERN = /^[!-~]+$/;
const FORBIDDEN_BATCH_ID_CHARS = /[/?#\\]/;
const URI_SCHEME_PATTERN = /^[A-Za-z][A-Za-z0-9+.-]*:/;

function _isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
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

const UuidSchema = z.string().regex(UUID_PATTERN);
const IsoTimestampSchema = z.string().refine(_isValidIsoTimestamp);
const BatchIdSchema = z.string().refine(_isValidBatchId);

const LostOrStaleSchema = z.union([
  _makeStrictPlainObjectSchema({ kind: z.literal("lost") }),
  _makeStrictPlainObjectSchema({ kind: z.literal("stale") }),
]);

const TextRefsSchema = z
  .array(z.number().int().min(0))
  .min(1)
  .max(MAX_GEOCODE_BATCH_SIZE)
  .refine((refs) => {
    return new Set(refs).size === refs.length;
  });

const CoveredChainSchema = _makeStrictPlainObjectSchema({
  chainIndex: z.number().int().min(0),
  status: z.enum(["found", "not_found"]),
  source: z.enum(["provider", "manual"]),
});

const RawSubmissionRecordSchema = _makeStrictPlainObjectSchema({
  submissionId: UuidSchema,
  sequenceNo: z.number().int().min(0),
  level: z.number().int().min(0).max(2),
  textRefs: TextRefsSchema,
  lookupCount: z.number().int().min(1).max(MAX_GEOCODE_BATCH_SIZE),
  firstCount: z.number().int().min(0).max(MAX_GEOCODE_BATCH_SIZE),
  status: z.enum([
    "reserved",
    "dispatching",
    "ambiguous",
    "accepted",
    "refused",
    "released",
  ]),
  providerBatchId: BatchIdSchema.nullable().optional(),
  deadlineAt: IsoTimestampSchema.nullable().optional(),
  retryUsed: z.boolean(),
}).refine((record) => {
  if (
    record.lookupCount !== record.textRefs.length ||
    record.firstCount > record.lookupCount
  ) {
    return false;
  }
  const hasBatchId = typeof record.providerBatchId === "string";
  const hasDeadline = typeof record.deadlineAt === "string";
  if (record.status === "accepted") {
    return hasBatchId && hasDeadline;
  }
  if (record.status === "reserved" || record.status === "released") {
    return !hasBatchId && !hasDeadline && !record.retryUsed;
  }
  return !hasBatchId && hasDeadline && !record.retryUsed;
});

const RawInspectOutcomeSchema = z.union([
  LostOrStaleSchema,
  _makeStrictPlainObjectSchema({
    kind: z.literal("ok"),
    covered: z.array(CoveredChainSchema).refine((items) => {
      const indexes = items.map((item) => {
        return item.chainIndex;
      });
      return new Set(indexes).size === indexes.length;
    }),
    submissions: z.array(RawSubmissionRecordSchema).refine((items) => {
      const ids = items.map((item) => {
        return item.submissionId.toLowerCase();
      });
      const sequences = items.map((item) => {
        return item.sequenceNo;
      });
      return (
        new Set(ids).size === ids.length &&
        new Set(sequences).size === sequences.length
      );
    }),
    lookupCount: z.number().int().min(0),
  }),
]);

const ReserveOutcomeSchema = z.union([
  LostOrStaleSchema,
  _makeStrictPlainObjectSchema({
    kind: z.literal("reserved"),
    submissionId: UuidSchema,
    textRefs: TextRefsSchema,
  }),
  _makeStrictPlainObjectSchema({ kind: z.literal("refresh") }),
  _makeStrictPlainObjectSchema({ kind: z.literal("allowance_reached") }),
  _makeStrictPlainObjectSchema({ kind: z.literal("daily_capacity_reached") }),
  _makeStrictPlainObjectSchema({
    kind: z.literal("geocoding_reconciliation_required"),
  }),
]);

const AuthorizeOutcomeSchema = z.union([
  LostOrStaleSchema,
  _makeStrictPlainObjectSchema({
    kind: z.literal("dispatch"),
    submissionId: UuidSchema,
    textRefs: TextRefsSchema,
  }),
  _makeStrictPlainObjectSchema({ kind: z.literal("refresh") }),
  _makeStrictPlainObjectSchema({
    kind: z.literal("geocoding_reconciliation_required"),
  }),
]);

const SettlementOutcomeSchema = z.union([
  _makeStrictPlainObjectSchema({
    kind: z.literal("accepted"),
    batchId: BatchIdSchema,
    deadlineAt: IsoTimestampSchema,
    lookupCount: z.number().int().min(1),
  }),
  _makeStrictPlainObjectSchema({ kind: z.literal("refused") }),
  _makeStrictPlainObjectSchema({
    kind: z.literal("geocoding_reconciliation_required"),
  }),
]);

const ClaimReadRetryOutcomeSchema = z.union([
  LostOrStaleSchema,
  _makeStrictPlainObjectSchema({ kind: z.literal("retry") }),
  _makeStrictPlainObjectSchema({ kind: z.literal("exhausted") }),
]);

const UpsertOutcomeSchema = z.union([
  LostOrStaleSchema,
  _makeStrictPlainObjectSchema({
    kind: z.literal("ok"),
    written: z.number().int().min(0),
  }),
]);

function _parseWithSchema<T>(
  options: Readonly<{ schema: z.ZodType<T>; raw: unknown }>,
): T {
  const parsed = options.schema.safeParse(options.raw);
  if (!parsed.success) {
    throw createGeocodeStoreError("invalid_response");
  }
  return parsed.data;
}

function _parseInspectOutcome(raw: unknown): GeocodeStoreInspectOutcome {
  const parsed = _parseWithSchema({ schema: RawInspectOutcomeSchema, raw });
  if (parsed.kind !== "ok") {
    return parsed;
  }
  const submissions: GeocodeSubmissionRecord[] = parsed.submissions.map(
    (record) => {
      return {
        submissionId: record.submissionId,
        sequenceNo: record.sequenceNo,
        level: record.level,
        textRefs: record.textRefs,
        lookupCount: record.lookupCount,
        firstCount: record.firstCount,
        status: record.status,
        providerBatchId: record.providerBatchId ?? undefined,
        deadlineAt: record.deadlineAt ?? undefined,
        retryUsed: record.retryUsed,
      };
    },
  );
  return {
    kind: "ok",
    covered: parsed.covered,
    submissions,
    lookupCount: parsed.lookupCount,
  };
}

function _parseSettleOutcome(raw: unknown): GeocodeStoreSettleOutcome {
  const fenced = LostOrStaleSchema.safeParse(raw);
  if (fenced.success) {
    return fenced.data;
  }
  return _parseWithSchema({ schema: SettlementOutcomeSchema, raw });
}

/**
 * Strict validators for every JSON response returned by the service-role
 * geocoding store and reconciliation RPCs. Rejects unexpected fields,
 * coerced types, and inconsistent state with a sanitized `invalid_response`
 * error.
 *
 * Used by `createSupabaseGeocodeDatasetStore` and `reconcileGeocodeSubmission`.
 */
export const GeocodeStoreResponseParsers = {
  /** Validates a `geocoding_submissions__inspect` JSON response. */
  parseInspectOutcome: _parseInspectOutcome,

  /** Validates a `geocoding_submissions__reserve` JSON response. */
  parseReserveOutcome: (raw: unknown): GeocodeStoreReserveOutcome => {
    return _parseWithSchema({ schema: ReserveOutcomeSchema, raw });
  },

  /** Validates a `geocoding_submissions__authorize` JSON response. */
  parseAuthorizeOutcome: (raw: unknown): GeocodeStoreAuthorizeOutcome => {
    return _parseWithSchema({ schema: AuthorizeOutcomeSchema, raw });
  },

  /** Validates a claim-fenced `geocoding_submissions__settle` response. */
  parseSettleOutcome: _parseSettleOutcome,

  /** Validates an independent `geocoding_submissions__reconcile` response. */
  parseSettlementOutcome: (raw: unknown): GeocodeSettlementOutcome => {
    return _parseWithSchema({ schema: SettlementOutcomeSchema, raw });
  },

  /** Validates a `geocoding_submissions__claim_read_retry` response. */
  parseClaimReadRetryOutcome: (
    raw: unknown,
  ): GeocodeStoreClaimReadRetryOutcome => {
    return _parseWithSchema({ schema: ClaimReadRetryOutcomeSchema, raw });
  },

  /** Validates an `upsert_provider_results` JSON response. */
  parseUpsertOutcome: (raw: unknown): GeocodeStoreUpsertOutcome => {
    return _parseWithSchema({ schema: UpsertOutcomeSchema, raw });
  },
};
