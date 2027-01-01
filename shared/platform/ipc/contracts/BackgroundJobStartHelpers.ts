import { BackgroundJobRowHelpers } from "$/platform/ipc/contracts/BackgroundJobRowHelpers.ts";
import { MAX_ADDRESS_COLUMNS } from "$/utils/geocoding/geocoding.constants.ts";
import { getRefusalFromGeocodeChains } from "$/utils/geocoding/getRefusalFromGeocodeChains/getRefusalFromGeocodeChains.ts";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding.ts";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types.ts";

/**
 * Every hint `rpc_background_jobs__start_geocode_dataset` raises when it
 * refuses to start finding a dataset's locations. Any other hint is treated
 * as an unrecognized failure and never crosses IPC.
 */
export const GEOCODE_START_REFUSAL_HINTS = [
  "dataset_editor_required",
  "chains_invalid",
  "too_many_addresses",
  "no_binding",
  "geocoding_settings_changed",
  "already_running",
  "geocoding_reconciliation_required",
  "allowance_exceeded",
] as const;

/** One of {@link GEOCODE_START_REFUSAL_HINTS}. */
export type GeocodeStartRefusalHint =
  (typeof GEOCODE_START_REFUSAL_HINTS)[number];

/**
 * The location settings a person agreed to, exactly as their save returned
 * them. The start request carries it so the database can refuse when the
 * settings changed after the agreement. `updatedAt` is the original text,
 * because a round trip through `Date` drops its microseconds.
 */
export type ExpectedGeocodeBinding = Pick<
  DatasetGeocodingBinding.T,
  | "id"
  | "updatedAt"
  | "datasetId"
  | "workspaceId"
  | "addressColumnIds"
  | "countryCode"
  | "language"
>;

/**
 * Request to start finding a dataset's locations. Accepting it can spend the
 * workspace's monthly lookups, so it must never be sent twice for one press.
 */
export type StartGeocodeDatasetOp = {
  kind: "startGeocodeDataset";
  datasetId: string;
  chains: readonly GeocodeChain[];
  expectedBinding: ExpectedGeocodeBinding;
};

/**
 * Reply when the database refused to start, which proves nothing started.
 * `remaining` is the lookups left this month, set only for
 * `allowance_exceeded` and null when the server gave no usable count.
 */
export type GeocodeStartRefusedReply = {
  kind: "startRefused";
  hint: GeocodeStartRefusalHint;
  remaining: number | null;
};

const REFUSAL_HINT_SET = new Set<unknown>(GEOCODE_START_REFUSAL_HINTS);
const TWO_LETTER_CODE_PATTERN = /^[a-z]{2}$/;
// Matches the timestamps `background_jobs__lock_geocode_binding` accepts.
const ISO_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}(:?\d{2})?)$/i;
const EXPECTED_BINDING_KEYS = [
  "id",
  "updatedAt",
  "datasetId",
  "workspaceId",
  "addressColumnIds",
  "countryCode",
  "language",
] as const satisfies ReadonlyArray<keyof ExpectedGeocodeBinding>;

function _isMatchingText(
  options: Readonly<{ value: unknown; pattern: RegExp }>,
): boolean {
  const { value, pattern } = options;
  return typeof value === "string" && pattern.test(value);
}

function _areAddressColumnIdsValid(value: unknown): boolean {
  if (!Array.isArray(value)) {
    return false;
  }
  const columnIds = value.filter(BackgroundJobRowHelpers.isValidUuid);
  const distinctIds = new Set(
    columnIds.map((columnId) => {
      return columnId.toLowerCase();
    }),
  );
  return (
    value.length >= 1 &&
    value.length <= MAX_ADDRESS_COLUMNS &&
    distinctIds.size === value.length
  );
}

function _copyExpectedBinding(
  binding: Readonly<ExpectedGeocodeBinding>,
): ExpectedGeocodeBinding {
  return {
    id: binding.id,
    updatedAt: binding.updatedAt,
    datasetId: binding.datasetId,
    workspaceId: binding.workspaceId,
    addressColumnIds: [...binding.addressColumnIds],
    countryCode: binding.countryCode,
    language: binding.language,
  };
}

function _parseExpectedBinding(
  raw: unknown,
): ExpectedGeocodeBinding | undefined {
  if (
    !BackgroundJobRowHelpers.isPlainRecord(raw) ||
    !BackgroundJobRowHelpers.hasExactKeys({
      record: raw,
      keys: EXPECTED_BINDING_KEYS,
    })
  ) {
    return undefined;
  }
  const isValid =
    [raw.id, raw.datasetId, raw.workspaceId].every(
      BackgroundJobRowHelpers.isValidUuid,
    ) &&
    _areAddressColumnIdsValid(raw.addressColumnIds) &&
    _isMatchingText({ value: raw.updatedAt, pattern: ISO_TIMESTAMP_PATTERN }) &&
    _isMatchingText({
      value: raw.countryCode,
      pattern: TWO_LETTER_CODE_PATTERN,
    }) &&
    _isMatchingText({ value: raw.language, pattern: TWO_LETTER_CODE_PATTERN });
  // Every field was checked above, and the copy drops the source reference.
  return isValid
    ? _copyExpectedBinding(raw as ExpectedGeocodeBinding)
    : undefined;
}

function _copyChains(chains: readonly GeocodeChain[]): GeocodeChain[] {
  return chains.map(({ addressKey, addressText, levels }) => {
    return {
      addressKey,
      addressText,
      levels: levels.map(({ level, text }) => {
        return { level, text };
      }),
    };
  });
}

function _parseStartOp(
  raw: Readonly<Record<string, unknown>>,
): StartGeocodeDatasetOp | undefined {
  const { datasetId, chains } = raw;
  if (
    raw.kind !== "startGeocodeDataset" ||
    !BackgroundJobRowHelpers.hasExactKeys({
      record: raw,
      keys: ["kind", "datasetId", "chains", "expectedBinding"],
    }) ||
    !BackgroundJobRowHelpers.isValidUuid(datasetId)
  ) {
    return undefined;
  }
  const expectedBinding = _parseExpectedBinding(raw.expectedBinding);
  if (
    expectedBinding === undefined ||
    expectedBinding.datasetId.toLowerCase() !== datasetId.toLowerCase() ||
    getRefusalFromGeocodeChains(chains) !== undefined
  ) {
    return undefined;
  }
  return {
    kind: "startGeocodeDataset",
    datasetId,
    // The limit check above proved the shape. Copy it so a caller changing
    // its list while the request waits cannot change what is sent.
    chains: _copyChains(chains as GeocodeChain[]),
    expectedBinding,
  };
}

function _isRefusalHint(value: unknown): value is GeocodeStartRefusalHint {
  return REFUSAL_HINT_SET.has(value);
}

function _parseStartRefusedReply(
  raw: Readonly<Record<string, unknown>>,
): GeocodeStartRefusedReply | undefined {
  const { hint, remaining } = raw;
  if (
    raw.kind !== "startRefused" ||
    !BackgroundJobRowHelpers.hasExactKeys({
      record: raw,
      keys: ["kind", "hint", "remaining"],
    }) ||
    !_isRefusalHint(hint)
  ) {
    return undefined;
  }
  if (remaining === null) {
    return { kind: "startRefused", hint, remaining: null };
  }
  return hint === "allowance_exceeded" &&
    BackgroundJobRowHelpers.isNonNegativeSafeInt(remaining)
    ? { kind: "startRefused", hint, remaining }
    : undefined;
}

/**
 * Validators for the request that starts finding a dataset's locations and
 * for its refusal. `BackgroundJobWire` uses the parsers at IPC and HTTP
 * boundaries, `JobHttpStartHelpers` uses the hint check on server errors, and
 * `createExpectedGeocodeBinding` uses the copy to build the request.
 */
export const BackgroundJobStartHelpers = {
  /** Validates a strict start request and returns an independent copy. */
  parseStartOp: _parseStartOp,

  /** Validates a strict refusal reply received over IPC. */
  parseStartRefusedReply: _parseStartRefusedReply,

  /** Returns whether `value` is one of {@link GEOCODE_START_REFUSAL_HINTS}. */
  isRefusalHint: _isRefusalHint,

  /** Copies only the seven agreed settings, in their original form. */
  copyExpectedBinding: _copyExpectedBinding,
};
