import { prop } from "@avandar/utils";
import { MAX_GEOCODE_BATCH_SIZE } from "@job-server/jobHandlers/geocodeDataset/createGeoapifyBatchProvider/createGeoapifyBatchProvider";
import { GeocodeInputValidation } from "@job-server/jobHandlers/geocodeDataset/GeocodeInputValidation/GeocodeInputValidation";
import { createGeocodeStoreError } from "@job-server/jobStore/createSupabaseJobStore/geocodeStoreRpcHelpers";
import { z } from "zod";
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

const UuidSchema = z
  .string()
  .regex(GeocodeInputValidation.GEOCODE_UUID_PATTERN);
const IsoTimestampSchema = z
  .string()
  .refine(GeocodeInputValidation.isValidIsoTimestamp);
const BatchIdSchema = z
  .string()
  .refine(GeocodeInputValidation.isValidGeocodeBatchId);

const LostOrStaleSchema = z.union([
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("lost"),
  }),
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("stale"),
  }),
]);

const TextRefsSchema = z
  .array(z.number().int().min(0))
  .min(1)
  .max(MAX_GEOCODE_BATCH_SIZE)
  .refine((refs) => {
    return new Set(refs).size === refs.length;
  });

const CoveredChainSchema = GeocodeInputValidation.makeStrictPlainObjectSchema({
  chainIndex: z.number().int().min(0),
  status: z.enum(["found", "not_found"]),
  source: z.enum(["provider", "manual"]),
});

const RawSubmissionRecordSchema =
  GeocodeInputValidation.makeStrictPlainObjectSchema({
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
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("lost"),
  }),
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("stale"),
    foundCount: z.number().int().min(0),
    notFoundCount: z.number().int().min(0),
    lookupCount: z.number().int().min(0),
  }),
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("ok"),
    covered: z.array(CoveredChainSchema).refine((items) => {
      const indexes = items.map(prop("chainIndex"));
      return new Set(indexes).size === indexes.length;
    }),
    submissions: z.array(RawSubmissionRecordSchema).refine((items) => {
      const ids = items.map((item) => {
        return item.submissionId.toLowerCase();
      });
      const sequences = items.map(prop("sequenceNo"));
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
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("reserved"),
    submissionId: UuidSchema,
    textRefs: TextRefsSchema,
  }),
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("refresh"),
  }),
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("allowance_reached"),
  }),
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("daily_capacity_reached"),
  }),
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("geocoding_reconciliation_required"),
  }),
]);

const AuthorizeOutcomeSchema = z.union([
  LostOrStaleSchema,
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("dispatch"),
    submissionId: UuidSchema,
    textRefs: TextRefsSchema,
  }),
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("refresh"),
  }),
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("geocoding_reconciliation_required"),
  }),
]);

const SettlementOutcomeSchema = z.union([
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("accepted"),
    batchId: BatchIdSchema,
    deadlineAt: IsoTimestampSchema,
    lookupCount: z.number().int().min(1),
  }),
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("refused"),
  }),
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("geocoding_reconciliation_required"),
  }),
]);

const ClaimReadRetryOutcomeSchema = z.union([
  LostOrStaleSchema,
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("retry"),
  }),
  GeocodeInputValidation.makeStrictPlainObjectSchema({
    kind: z.literal("exhausted"),
  }),
]);

const UpsertOutcomeSchema = z.union([
  LostOrStaleSchema,
  GeocodeInputValidation.makeStrictPlainObjectSchema({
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
