/**
 * Revision hashing, deep validation/freezing, and zero-PII error normalization
 * for location settings bindings and complete found-location snapshots.
 */

import {
  MAX_ADDRESS_COLUMNS,
  MAX_ADDRESS_KEY_BYTES,
} from "$/utils/geocoding/geocoding.constants";
import {
  getHttpAuthDeniedStatusFromError,
  getVettedErrorCodeFromError,
  isLocationAuthDeniedError,
  LocationAuthDeniedError,
} from "@/clients/datasets/GeocodedAddressClient/awaitSanitizedFoundLocationWebCall";
import { WorkspaceMembershipDeniedError } from "@/clients/qetl/assertWorkspaceMembership/WorkspaceMembershipDeniedError";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { LocationReadScopeError } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { LocationReadScopeTicket } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import type { LocationSnapshotKind } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots.types";

const CANONICAL_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NON_WHITESPACE_PATTERN = /\S/;
const UTF8_ENCODER = new TextEncoder();

const BINDING_ERROR_MESSAGE = "Failed to read location settings";
const FOUND_ERROR_MESSAGE = "Failed to read found locations";
const DUPLICATE_KEY_MESSAGE =
  "Found location rows contain duplicate address keys";

const SAFE_LOCATION_ERROR_CODES: ReadonlySet<string> = new Set([
  "22003",
  "22023",
  "22P02",
  "23502",
  "23503",
  "23505",
  "23514",
  "42501",
  "P0002",
  "PGRST301",
  "PGRST302",
  "PGRST303",
]);

function _getDirectSafeLocationErrorCode(error: unknown): string | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    SAFE_LOCATION_ERROR_CODES.has(error.code)
  ) {
    return error.code;
  }
  return undefined;
}

/** Shared frozen empty array returned for unbound or zero-row datasets. */
export const EMPTY_FOUND_LOCATIONS: GeocodedAddress.T[] = [];
Object.freeze(EMPTY_FOUND_LOCATIONS);

function _isCanonicalUuid(value: unknown): value is string {
  return typeof value === "string" && CANONICAL_UUID_PATTERN.test(value);
}

function _isNonBlankString(value: unknown): value is string {
  return typeof value === "string" && NON_WHITESPACE_PATTERN.test(value);
}

function _isValidCoordinate(
  options: Readonly<{ value: number | undefined; maxAbs: number }>,
): boolean {
  const { value, maxAbs } = options;
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Math.abs(value) <= maxAbs
  );
}

function _hasEmptyProviderScores(row: Readonly<GeocodedAddress.T>): boolean {
  return (
    row.precision === undefined &&
    row.matchedLevel === undefined &&
    row.confidence === undefined
  );
}

function _hasValidOptionalScores(row: Readonly<GeocodedAddress.T>): boolean {
  if (
    row.matchedLevel !== undefined &&
    (!Number.isInteger(row.matchedLevel) ||
      row.matchedLevel < 0 ||
      row.matchedLevel > 2)
  ) {
    return false;
  }
  if (
    row.confidence !== undefined &&
    (!Number.isFinite(row.confidence) ||
      row.confidence < 0 ||
      row.confidence > 1)
  ) {
    return false;
  }
  return true;
}

function _hasValidBindingColumns(
  binding: Readonly<DatasetGeocodingBinding.T>,
): boolean {
  if (
    !_isCanonicalUuid(binding.latitudeColumnId) ||
    !_isCanonicalUuid(binding.longitudeColumnId) ||
    !_isCanonicalUuid(binding.matchColumnId)
  ) {
    return false;
  }
  const outputs = new Set<string>([
    binding.latitudeColumnId,
    binding.longitudeColumnId,
    binding.matchColumnId,
  ]);
  if (
    outputs.size !== 3 ||
    !Array.isArray(binding.addressColumnIds) ||
    binding.addressColumnIds.length === 0 ||
    binding.addressColumnIds.length > MAX_ADDRESS_COLUMNS
  ) {
    return false;
  }
  const seenInputs = new Set<string>();
  return binding.addressColumnIds.every((columnId) => {
    if (
      !_isCanonicalUuid(columnId) ||
      outputs.has(columnId) ||
      seenInputs.has(columnId)
    ) {
      return false;
    }
    seenInputs.add(columnId);
    return true;
  });
}

function _hasLegalFoundRowFields(row: Readonly<GeocodedAddress.T>): boolean {
  if (row.source !== "provider" && row.source !== "manual") {
    return false;
  }
  if (row.status === "found") {
    if (
      !_isValidCoordinate({ value: row.latitude, maxAbs: 90 }) ||
      !_isValidCoordinate({ value: row.longitude, maxAbs: 180 })
    ) {
      return false;
    }
  } else if (
    row.status !== "not_found" ||
    row.source === "manual" ||
    row.latitude !== undefined ||
    row.longitude !== undefined ||
    !_hasEmptyProviderScores(row)
  ) {
    return false;
  }
  if (row.source === "manual" && !_hasEmptyProviderScores(row)) {
    return false;
  }
  return _hasValidOptionalScores(row);
}

type AssertValidFoundRowOptions = Readonly<{
  row: unknown;
  ticket: Readonly<LocationReadScopeTicket>;
  binding: Readonly<DatasetGeocodingBinding.T>;
  seenIds: Set<string>;
  idByKey: Map<string, string>;
}>;

function _assertValidFoundRow(
  options: AssertValidFoundRowOptions,
): GeocodedAddress.T {
  const { row, ticket, binding, seenIds, idByKey } = options;
  if (typeof row !== "object" || row === null || Array.isArray(row)) {
    throw new Error(FOUND_ERROR_MESSAGE);
  }
  const candidate = row as GeocodedAddress.T;
  if (
    !_isCanonicalUuid(candidate.id) ||
    !_isCanonicalUuid(candidate.datasetId) ||
    !_isCanonicalUuid(candidate.workspaceId) ||
    candidate.datasetId !== ticket.datasetId ||
    candidate.workspaceId !== ticket.workspaceId ||
    candidate.datasetId !== binding.datasetId ||
    candidate.workspaceId !== binding.workspaceId ||
    !_isNonBlankString(candidate.addressKey) ||
    UTF8_ENCODER.encode(candidate.addressKey).byteLength >
      MAX_ADDRESS_KEY_BYTES ||
    !_isNonBlankString(candidate.addressText) ||
    !_hasLegalFoundRowFields(candidate) ||
    seenIds.has(candidate.id)
  ) {
    throw new Error(FOUND_ERROR_MESSAGE);
  }
  const existingId = idByKey.get(candidate.addressKey);
  if (existingId !== undefined && existingId !== candidate.id) {
    throw new Error(DUPLICATE_KEY_MESSAGE);
  }
  seenIds.add(candidate.id);
  idByKey.set(candidate.addressKey, candidate.id);
  return Object.freeze({ ...candidate });
}

/**
 * Computes a stable revision string for a dataset's location settings from the
 * ordered tuple of binding ID, `updatedAt`, ordered address column IDs,
 * country code, language, and the three output column IDs.
 *
 * Consumed by catalog snapshot guards and dataset load projection keys.
 */
export function getGeocodingBindingRevision(
  binding: Readonly<DatasetGeocodingBinding.T>,
): string;
export function getGeocodingBindingRevision(binding: null | undefined): null;
export function getGeocodingBindingRevision(
  binding: Readonly<DatasetGeocodingBinding.T> | null | undefined,
): string | null;
export function getGeocodingBindingRevision(
  binding: Readonly<DatasetGeocodingBinding.T> | null | undefined,
): string | null {
  if (binding === null || binding === undefined) {
    return null;
  }
  return JSON.stringify([
    binding.id,
    binding.updatedAt,
    [...binding.addressColumnIds],
    binding.countryCode,
    binding.language,
    binding.latitudeColumnId,
    binding.longitudeColumnId,
    binding.matchColumnId,
  ]);
}

/**
 * Validates that a binding belongs to `ticket`'s dataset and workspace with
 * legal column IDs, returning a frozen copy or `null` when absent.
 */
export function validateAndFreezeBinding(
  options: Readonly<{
    binding: DatasetGeocodingBinding.T | null | undefined;
    ticket: Readonly<LocationReadScopeTicket>;
  }>,
): DatasetGeocodingBinding.T | null {
  const { binding, ticket } = options;
  if (binding === null || binding === undefined) {
    return null;
  }
  if (
    typeof binding !== "object" ||
    Array.isArray(binding) ||
    !_isCanonicalUuid(binding.id) ||
    !_isCanonicalUuid(binding.datasetId) ||
    !_isCanonicalUuid(binding.workspaceId) ||
    binding.datasetId !== ticket.datasetId ||
    binding.workspaceId !== ticket.workspaceId ||
    !_hasValidBindingColumns(binding) ||
    !_isNonBlankString(binding.countryCode) ||
    !_isNonBlankString(binding.language) ||
    !_isNonBlankString(binding.updatedAt)
  ) {
    throw new Error(BINDING_ERROR_MESSAGE);
  }
  const frozenInputIds: DatasetColumn.Id[] = [...binding.addressColumnIds];
  Object.freeze(frozenInputIds);
  return Object.freeze({
    ...binding,
    addressColumnIds: frozenInputIds,
  });
}

/**
 * Validates dataset/workspace ownership, row invariants, and address-key
 * uniqueness across every row, returning a deeply frozen snapshot array.
 */
export function validateAndFreezeFoundLocations(
  options: Readonly<{
    rows: readonly GeocodedAddress.T[];
    ticket: Readonly<LocationReadScopeTicket>;
    binding: Readonly<DatasetGeocodingBinding.T>;
  }>,
): GeocodedAddress.T[] {
  if (!Array.isArray(options.rows)) {
    throw new Error(FOUND_ERROR_MESSAGE);
  }
  if (options.rows.length === 0) {
    return EMPTY_FOUND_LOCATIONS;
  }
  const seenIds = new Set<string>();
  const idByKey = new Map<string, string>();
  const frozenRows: GeocodedAddress.T[] = options.rows.map((row) => {
    return _assertValidFoundRow({
      row,
      ticket: options.ticket,
      binding: options.binding,
      seenIds,
      idByKey,
    });
  });
  Object.freeze(frozenRows);
  return frozenRows;
}

/**
 * Normalizes a location catalog failure into a fixed, PII-free error without
 * raw causes while preserving scope/authorization denial instances, HTTP
 * 401/403 denials, and vetted machine-readable error codes.
 */
export function normalizeLocationCatalogError(
  options: Readonly<{ error: unknown; kind: LocationSnapshotKind }>,
): Error {
  const { error, kind } = options;
  if (
    error instanceof LocationReadScopeError ||
    error instanceof WorkspaceMembershipDeniedError ||
    error instanceof WorkspaceRelationsDeniedError
  ) {
    return error;
  }
  const message =
    kind === "binding" ? BINDING_ERROR_MESSAGE : FOUND_ERROR_MESSAGE;
  const authStatus = isLocationAuthDeniedError(error)
    ? error.status
    : getHttpAuthDeniedStatusFromError(error);
  if (authStatus !== undefined) {
    const code = getVettedErrorCodeFromError({
      error,
      safeCodes: SAFE_LOCATION_ERROR_CODES,
    });
    return new LocationAuthDeniedError({
      message,
      status: authStatus,
      ...(code !== undefined ? { code } : {}),
    });
  }
  if (
    kind === "found" &&
    error instanceof Error &&
    error.message === DUPLICATE_KEY_MESSAGE
  ) {
    return new Error(DUPLICATE_KEY_MESSAGE);
  }
  const safeError = new Error(message);
  const directCode = _getDirectSafeLocationErrorCode(error);
  if (directCode !== undefined) {
    Object.assign(safeError, { code: directCode });
  }
  return safeError;
}
