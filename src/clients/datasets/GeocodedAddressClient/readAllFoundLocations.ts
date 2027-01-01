import { GeocodedAddressParsers } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import { MAX_ADDRESS_KEY_BYTES } from "$/utils/geocoding/geocoding.constants";
import { awaitPostgrestPageRequest } from "./awaitPostgrestPageRequest";
import { awaitSanitizedFoundLocationWebCall } from "./awaitSanitizedFoundLocationWebCall";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { Platform } from "$/platform/types/Platform.types";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { SqliteTransport } from "@avandar/clients";

const CANONICAL_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NON_WHITESPACE_PATTERN = /\S/;
const UTF8_ENCODER = new TextEncoder();

/** Dependencies and query limits for one complete found-locations read. */
export type ReadAllFoundLocationsOptions = {
  datasetId: Dataset.Id;
  getDbClient: () => AvaSupabaseDBClient;
  waitForPlatform: () => Promise<Platform>;
  isOnline?: () => boolean;
  sqliteTransport: SqliteTransport;
  pageSize: number;
};

type ReadWebFoundLocationPageOptions = {
  getDbClient: () => AvaSupabaseDBClient;
  isOnline?: () => boolean;
  datasetId: Dataset.Id;
  lastId: GeocodedAddress.Id | undefined;
  pageSize: number;
};

type ReadFoundLocationPageOptions = {
  useDesktop: boolean;
  getDbClient: () => AvaSupabaseDBClient;
  isOnline?: () => boolean;
  sqliteTransport: SqliteTransport;
  datasetId: Dataset.Id;
  lastId: GeocodedAddress.Id | undefined;
  pageSize: number;
};

function _isCanonicalUuid(value: string): boolean {
  return CANONICAL_UUID_PATTERN.test(value);
}

function _isNonBlankText(value: string): boolean {
  return NON_WHITESPACE_PATTERN.test(value);
}

function _isValidCoordinate(
  options: Readonly<{ value: number | undefined; maxAbs: number }>,
): boolean {
  const { value, maxAbs } = options;
  return (
    value !== undefined && Number.isFinite(value) && Math.abs(value) <= maxAbs
  );
}

function _hasEmptyProviderScoreFields(
  row: Readonly<GeocodedAddress.T>,
): boolean {
  return (
    row.precision === undefined &&
    row.matchedLevel === undefined &&
    row.confidence === undefined
  );
}

function _hasValidOptionalScoreRanges(
  row: Readonly<GeocodedAddress.T>,
): boolean {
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

function _hasLegalStatusAndSourceFields(
  row: Readonly<GeocodedAddress.T>,
): boolean {
  if (row.status === "found") {
    if (
      !_isValidCoordinate({ value: row.latitude, maxAbs: 90 }) ||
      !_isValidCoordinate({ value: row.longitude, maxAbs: 180 })
    ) {
      return false;
    }
  } else if (
    row.source === "manual" ||
    row.latitude !== undefined ||
    row.longitude !== undefined ||
    !_hasEmptyProviderScoreFields(row)
  ) {
    return false;
  }
  if (row.source === "manual" && !_hasEmptyProviderScoreFields(row)) {
    return false;
  }
  return _hasValidOptionalScoreRanges(row);
}

function _assertValidFoundLocationRow(
  options: Readonly<{
    row: Readonly<GeocodedAddress.T>;
    expectedDatasetId: Dataset.Id;
  }>,
): void {
  const { row, expectedDatasetId } = options;
  if (
    !_isCanonicalUuid(row.id) ||
    !_isCanonicalUuid(row.datasetId) ||
    !_isCanonicalUuid(row.workspaceId)
  ) {
    throw new Error("Found location row contains a non-canonical identifier");
  }
  if (row.datasetId !== expectedDatasetId) {
    throw new Error(
      "Found location row does not belong to the requested dataset",
    );
  }
  if (
    !_isNonBlankText(row.addressKey) ||
    UTF8_ENCODER.encode(row.addressKey).byteLength > MAX_ADDRESS_KEY_BYTES
  ) {
    throw new Error("Found location row contains an invalid address key");
  }
  if (!_isNonBlankText(row.addressText)) {
    throw new Error("Found location row contains an invalid address text");
  }
  if (!_hasLegalStatusAndSourceFields(row)) {
    throw new Error(
      "Found location row has invalid status, source, or coordinates",
    );
  }
}

function _parseAndValidateRow(
  options: Readonly<{ rawRow: unknown; expectedDatasetId: Dataset.Id }>,
): GeocodedAddress.T {
  const { rawRow, expectedDatasetId } = options;
  if (typeof rawRow !== "object" || rawRow === null || Array.isArray(rawRow)) {
    throw new Error("Found location row is malformed");
  }
  const parsedRow = (() => {
    try {
      return GeocodedAddressParsers.fromDBReadToModelRead(
        rawRow as GeocodedAddress.T<"DBRead">,
      );
    } catch {
      throw new Error("Found location row is malformed");
    }
  })();
  _assertValidFoundLocationRow({ row: parsedRow, expectedDatasetId });
  return parsedRow;
}

function _areFoundLocationRowsEqual(
  options: Readonly<{
    existing: Readonly<GeocodedAddress.T>;
    candidate: Readonly<GeocodedAddress.T>;
  }>,
): boolean {
  const { existing, candidate } = options;
  return (
    existing.id === candidate.id &&
    existing.workspaceId === candidate.workspaceId &&
    existing.datasetId === candidate.datasetId &&
    existing.addressKey === candidate.addressKey &&
    existing.addressText === candidate.addressText &&
    existing.status === candidate.status &&
    existing.latitude === candidate.latitude &&
    existing.longitude === candidate.longitude &&
    existing.precision === candidate.precision &&
    existing.matchedLevel === candidate.matchedLevel &&
    existing.matchedLabel === candidate.matchedLabel &&
    existing.confidence === candidate.confidence &&
    existing.source === candidate.source &&
    existing.createdAt === candidate.createdAt &&
    existing.updatedAt === candidate.updatedAt
  );
}

function _assertConsistentBoundaryRow(
  options: Readonly<{
    row: Readonly<GeocodedAddress.T>;
    byId: ReadonlyMap<GeocodedAddress.Id, GeocodedAddress.T>;
  }>,
): void {
  const existingBoundary = options.byId.get(options.row.id);
  if (
    existingBoundary === undefined ||
    !_areFoundLocationRowsEqual({
      existing: existingBoundary,
      candidate: options.row,
    })
  ) {
    throw new Error("Found location boundary row does not match previous page");
  }
}

function _validateOrderedPage(
  options: Readonly<{
    parsedRows: readonly GeocodedAddress.T[];
    lastId: GeocodedAddress.Id | undefined;
    byId: ReadonlyMap<GeocodedAddress.Id, GeocodedAddress.T>;
    idByAddressKey: ReadonlyMap<string, GeocodedAddress.Id>;
  }>,
): void {
  const { parsedRows, lastId, byId, idByAddressKey } = options;
  const pageIdByAddressKey = new Map<string, GeocodedAddress.Id>();

  parsedRows.forEach((row, index) => {
    const prevRow = index > 0 ? parsedRows[index - 1] : undefined;
    if (
      (prevRow !== undefined && row.id <= prevRow.id) ||
      (lastId !== undefined && row.id < lastId)
    ) {
      throw new Error("Found location rows are not ordered by ID");
    }
    if (lastId !== undefined && index === 0 && row.id === lastId) {
      _assertConsistentBoundaryRow({ row, byId });
    }
    const existingIdForKey =
      idByAddressKey.get(row.addressKey) ??
      pageIdByAddressKey.get(row.addressKey);
    if (existingIdForKey !== undefined && existingIdForKey !== row.id) {
      throw new Error("Found location rows contain duplicate address keys");
    }
    pageIdByAddressKey.set(row.addressKey, row.id);
  });
}

function _commitValidatedPage(
  options: Readonly<{
    parsedRows: readonly GeocodedAddress.T[];
    byId: Map<GeocodedAddress.Id, GeocodedAddress.T>;
    idByAddressKey: Map<string, GeocodedAddress.Id>;
  }>,
): void {
  const { parsedRows, byId, idByAddressKey } = options;
  parsedRows.forEach((row) => {
    idByAddressKey.set(row.addressKey, row.id);
    byId.set(row.id, row);
  });
}

async function _readWebFoundLocationPage(
  options: Readonly<ReadWebFoundLocationPageOptions>,
): Promise<unknown[]> {
  const baseQuery = options
    .getDbClient()
    .from("datasets__geocoded_addresses")
    .select("*")
    .eq("dataset_id", options.datasetId)
    .order("id", { ascending: true });
  const pageQuery =
    options.lastId === undefined
      ? baseQuery
      : baseQuery.gt("id", options.lastId);
  const response = await awaitSanitizedFoundLocationWebCall({
    request: awaitPostgrestPageRequest(pageQuery.limit(options.pageSize)),
    fallbackMessage: "Failed to read found locations",
    allowTransientTransportClassification: options.lastId === undefined,
    isOnline: options.isOnline,
  });
  const data =
    typeof response === "object" && response !== null
      ? response.data
      : undefined;
  if (!Array.isArray(data)) {
    throw new Error("Failed to read found locations: expected array response");
  }
  return data;
}

async function _readDesktopFoundLocationPage(
  options: Readonly<{
    sqliteTransport: SqliteTransport;
    datasetId: Dataset.Id;
    lastId: GeocodedAddress.Id | undefined;
    pageSize: number;
  }>,
): Promise<unknown[]> {
  const request =
    options.lastId === undefined
      ? {
          sql: 'select * from "datasets__geocoded_addresses" where "dataset_id" = ? order by "id" asc limit ?',
          params: [options.datasetId, options.pageSize],
        }
      : {
          sql: 'select * from "datasets__geocoded_addresses" where "dataset_id" = ? and "id" > ? order by "id" asc limit ?',
          params: [options.datasetId, options.lastId, options.pageSize],
        };
  const result = await options.sqliteTransport.query(request);
  const rows =
    typeof result === "object" && result !== null ? result.rows : undefined;
  if (!Array.isArray(rows)) {
    throw new Error("Failed to read found locations: expected array response");
  }
  return rows;
}

async function _readFoundLocationPage(
  options: Readonly<ReadFoundLocationPageOptions>,
): Promise<unknown[]> {
  const rawRows = options.useDesktop
    ? await _readDesktopFoundLocationPage({
        sqliteTransport: options.sqliteTransport,
        datasetId: options.datasetId,
        lastId: options.lastId,
        pageSize: options.pageSize,
      })
    : await _readWebFoundLocationPage({
        getDbClient: options.getDbClient,
        isOnline: options.isOnline,
        datasetId: options.datasetId,
        lastId: options.lastId,
        pageSize: options.pageSize,
      });
  if (rawRows.length > options.pageSize) {
    throw new Error("Found location page exceeded requested page size");
  }
  return rawRows;
}

/**
 * Reads every found location for one dataset using count-free ID keyset pages
 * after awaiting platform readiness, pinning one backend for the full read,
 * and validating every page and row before committing local buffers.
 *
 * Called by `GeocodedAddressClient.getAllByDatasetId`.
 */
export async function readAllFoundLocations(
  options: Readonly<ReadAllFoundLocationsOptions>,
): Promise<GeocodedAddress.T[]> {
  const useDesktop = (await options.waitForPlatform()) === "desktop";
  const byId = new Map<GeocodedAddress.Id, GeocodedAddress.T>();
  const idByAddressKey = new Map<string, GeocodedAddress.Id>();
  let lastId: GeocodedAddress.Id | undefined;

  // Keyset cursor loop: stops once a page returns fewer than `pageSize` rows.
  for (;;) {
    const rawRows = await _readFoundLocationPage({
      useDesktop,
      getDbClient: options.getDbClient,
      isOnline: options.isOnline,
      sqliteTransport: options.sqliteTransport,
      datasetId: options.datasetId,
      lastId,
      pageSize: options.pageSize,
    });
    const parsedRows = rawRows.map((rawRow) => {
      return _parseAndValidateRow({
        rawRow,
        expectedDatasetId: options.datasetId,
      });
    });
    _validateOrderedPage({ parsedRows, lastId, byId, idByAddressKey });
    if (rawRows.length < options.pageSize) {
      _commitValidatedPage({ parsedRows, byId, idByAddressKey });
      return [...byId.values()];
    }
    const pageLastId = parsedRows.at(-1)?.id;
    if (
      pageLastId === undefined ||
      (lastId !== undefined && pageLastId <= lastId)
    ) {
      throw new Error("Found location pagination cursor did not advance");
    }
    _commitValidatedPage({ parsedRows, byId, idByAddressKey });
    lastId = pageLastId;
  }
}
