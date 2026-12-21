import { createServiceClient } from "@avandar/clients";
import { withLogger } from "@avandar/logger";
import { withQueryHooks } from "@avandar/query-hooks";
import { objectKeys } from "@avandar/utils";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { GeocodedAddressParsers } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import { isDesktop } from "$/platform/isDesktop";
import { ipcSqliteTransport } from "$/RdbCrudClient/ipcSqliteTransport";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { ServiceClient, SqliteTransport } from "@avandar/clients";
import type { ILogger, WithLogger } from "@avandar/logger";
import type { WithQueryHooks } from "@avandar/query-hooks";

const DEFAULT_PAGE_SIZE = 500;
const MAX_PAGE_SIZE = 1_000;

type SetManualLocationParams = {
  datasetId: Dataset.Id;
  addressKey: string;
  addressText: string;
  latitude: number;
  longitude: number;
  matchedLabel: string | undefined;
};

type ReadFoundLocationPageOptions = {
  useDesktop: boolean;
  getDbClient: () => AvaSupabaseDBClient;
  sqliteTransport: SqliteTransport;
  datasetId: Dataset.Id;
  lastId: GeocodedAddress.Id | undefined;
  pageSize: number;
};

type ReadAllFoundLocationsOptions = {
  datasetId: Dataset.Id;
  getDbClient: () => AvaSupabaseDBClient;
  isDesktop: () => boolean;
  sqliteTransport: SqliteTransport;
  pageSize: number;
};

type BuildQueriesOptions = {
  clientLogger: ILogger;
  getDbClient: () => AvaSupabaseDBClient;
  isDesktop: () => boolean;
  sqliteTransport: SqliteTransport;
  pageSize: number;
};

type GeocodedAddressQueries = {
  /** Every found location of the dataset, ordered by ID. */
  getAllByDatasetId: (
    params: Readonly<{
      datasetId: Dataset.Id;
    }>,
  ) => Promise<GeocodedAddress.T[]>;
};

type GeocodedAddressMutations = {
  /**
   * Places one address by hand, replacing any lookup result for it,
   * and returns the saved location.
   */
  setManualLocation: (
    params: Readonly<SetManualLocationParams>,
  ) => Promise<GeocodedAddress.T>;

  /**
   * Removes a hand-placed location, so the address is not located yet.
   * A lookup result for the same address is left as it is.
   */
  clearManualLocation: (
    params: Readonly<{
      datasetId: Dataset.Id;
      addressKey: string;
    }>,
  ) => Promise<void>;
};

type IGeocodedAddressClient = ServiceClient &
  GeocodedAddressQueries &
  GeocodedAddressMutations;

function _hasErrorCode(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return false;
  }
  return typeof error.code === "string" && error.code.trim().length > 0;
}

function _rethrowSanitizedWebError(
  options: Readonly<{ error: unknown; fallbackMessage: string }>,
): never {
  if (_hasErrorCode(options.error)) {
    throw options.error;
  }
  throw new Error(options.fallbackMessage);
}

async function _awaitSanitizedWebCall<T>(
  options: Readonly<{ request: PromiseLike<T>; fallbackMessage: string }>,
): Promise<T> {
  try {
    return await options.request;
  } catch (error) {
    _rethrowSanitizedWebError({
      error,
      fallbackMessage: options.fallbackMessage,
    });
  }
}

async function _readWebFoundLocationPage(
  options: Readonly<{
    getDbClient: () => AvaSupabaseDBClient;
    datasetId: Dataset.Id;
    lastId: GeocodedAddress.Id | undefined;
    pageSize: number;
  }>,
): Promise<Array<Record<string, unknown>>> {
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
  const { data } = await _awaitSanitizedWebCall({
    request: pageQuery.limit(options.pageSize).throwOnError(),
    fallbackMessage: "Failed to read found locations",
  });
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
): Promise<Array<Record<string, unknown>>> {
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
  const { rows } = await options.sqliteTransport.query(request);
  return rows;
}

async function _readFoundLocationPage(
  options: Readonly<ReadFoundLocationPageOptions>,
): Promise<Array<Record<string, unknown>>> {
  if (options.useDesktop) {
    return await _readDesktopFoundLocationPage({
      sqliteTransport: options.sqliteTransport,
      datasetId: options.datasetId,
      lastId: options.lastId,
      pageSize: options.pageSize,
    });
  }
  return await _readWebFoundLocationPage({
    getDbClient: options.getDbClient,
    datasetId: options.datasetId,
    lastId: options.lastId,
    pageSize: options.pageSize,
  });
}

function _appendOrderedPage(
  options: Readonly<{
    parsedRows: readonly GeocodedAddress.T[];
    lastId: GeocodedAddress.Id | undefined;
    byId: Map<GeocodedAddress.Id, GeocodedAddress.T>;
    idByAddressKey: Map<string, GeocodedAddress.Id>;
  }>,
): GeocodedAddress.Id | undefined {
  const { parsedRows, lastId, byId, idByAddressKey } = options;
  parsedRows.forEach((row, index) => {
    const prevRow = index > 0 ? parsedRows[index - 1] : undefined;
    if (
      (prevRow !== undefined && row.id <= prevRow.id) ||
      (lastId !== undefined && row.id < lastId)
    ) {
      throw new Error("Found location rows are not ordered by ID");
    }
    const existingIdForKey = idByAddressKey.get(row.addressKey);
    if (existingIdForKey === undefined) {
      idByAddressKey.set(row.addressKey, row.id);
    } else if (existingIdForKey !== row.id) {
      throw new Error("Found location rows contain duplicate address keys");
    }
    byId.set(row.id, row);
  });
  return parsedRows.at(-1)?.id;
}

async function _readAllFoundLocations(
  options: Readonly<ReadAllFoundLocationsOptions>,
): Promise<GeocodedAddress.T[]> {
  const useDesktop = options.isDesktop();
  const byId = new Map<GeocodedAddress.Id, GeocodedAddress.T>();
  const idByAddressKey = new Map<string, GeocodedAddress.Id>();
  let lastId: GeocodedAddress.Id | undefined;

  // Keyset cursor loop: stops once a page returns fewer than `pageSize` rows.
  for (;;) {
    const rawRows = await _readFoundLocationPage({
      useDesktop,
      getDbClient: options.getDbClient,
      sqliteTransport: options.sqliteTransport,
      datasetId: options.datasetId,
      lastId,
      pageSize: options.pageSize,
    });
    const parsedRows = rawRows.map((rawRow) => {
      return GeocodedAddressParsers.fromDBReadToModelRead(
        rawRow as GeocodedAddress.T<"DBRead">,
      );
    });
    const pageLastId = _appendOrderedPage({
      parsedRows,
      lastId,
      byId,
      idByAddressKey,
    });
    if (rawRows.length < options.pageSize) {
      return [...byId.values()];
    }
    if (
      pageLastId === undefined ||
      (lastId !== undefined && pageLastId <= lastId)
    ) {
      throw new Error("Found location pagination cursor did not advance");
    }
    lastId = pageLastId;
  }
}

function _buildQueries(
  options: Readonly<BuildQueriesOptions>,
): GeocodedAddressQueries {
  const {
    clientLogger,
    getDbClient,
    isDesktop: isDesktopFn,
    sqliteTransport,
    pageSize,
  } = options;
  return {
    getAllByDatasetId: async ({ datasetId }) => {
      const logger = clientLogger.appendName("getAllByDatasetId");
      logger.log("Reading found locations", { datasetId });
      const rows = await _readAllFoundLocations({
        datasetId,
        getDbClient,
        isDesktop: isDesktopFn,
        sqliteTransport,
        pageSize,
      });
      logger.log("Read found locations", { datasetId, count: rows.length });
      return rows;
    },
  };
}

function _buildMutations(
  options: Readonly<{
    clientLogger: ILogger;
    getDbClient: () => AvaSupabaseDBClient;
  }>,
): GeocodedAddressMutations {
  const { clientLogger, getDbClient } = options;
  return {
    setManualLocation: async (params) => {
      const logger = clientLogger.appendName("setManualLocation");
      logger.log("Placing a location by hand", { datasetId: params.datasetId });
      const { data } = await _awaitSanitizedWebCall({
        request: getDbClient()
          .rpc("rpc_datasets__set_manual_location", {
            p_dataset_id: params.datasetId,
            p_address_key: params.addressKey,
            p_address_text: params.addressText,
            p_latitude: params.latitude,
            p_longitude: params.longitude,
            p_matched_label: params.matchedLabel ?? "",
          })
          .throwOnError(),
        fallbackMessage: "Failed to save manual location",
      });
      return GeocodedAddressParsers.fromDBReadToModelRead(data);
    },
    clearManualLocation: async (params) => {
      const logger = clientLogger.appendName("clearManualLocation");
      logger.log("Clearing a location placed by hand", {
        datasetId: params.datasetId,
      });
      await _awaitSanitizedWebCall({
        request: getDbClient()
          .rpc("rpc_datasets__clear_manual_location", {
            p_dataset_id: params.datasetId,
            p_address_key: params.addressKey,
          })
          .throwOnError(),
        fallbackMessage: "Failed to clear manual location",
      });
    },
  };
}

function _validatePageSize(pageSize: number): void {
  if (
    !Number.isInteger(pageSize) ||
    pageSize <= 0 ||
    pageSize > MAX_PAGE_SIZE
  ) {
    throw new Error(
      `pageSize must be an integer between 1 and ${MAX_PAGE_SIZE}`,
    );
  }
}

/**
 * Builds the found-locations client with count-free ID keyset paging and
 * manual-location RPCs. Tests inject fakes through `options`; app code
 * uses `GeocodedAddressClient`.
 *
 * Do not add generic CRUD mixins or log address fields: found locations
 * carry user addresses and coordinates, so logs record only dataset IDs
 * and row counts.
 */
export function createGeocodedAddressClient(
  options?: Readonly<{
    getDbClient?: () => AvaSupabaseDBClient;
    isDesktop?: () => boolean;
    sqliteTransport?: SqliteTransport;
    pageSize?: number;
  }>,
): WithLogger<
  WithQueryHooks<
    IGeocodedAddressClient,
    keyof GeocodedAddressQueries,
    keyof GeocodedAddressMutations
  >
> {
  const {
    getDbClient = () => {
      return AvaSupabase.db();
    },
    isDesktop: isDesktopFn = isDesktop,
    sqliteTransport = ipcSqliteTransport,
    pageSize = DEFAULT_PAGE_SIZE,
  } = options ?? {};
  _validatePageSize(pageSize);
  const baseClient = createServiceClient("GeocodedAddressClient");
  return withLogger(baseClient, (clientLogger) => {
    const queries = _buildQueries({
      clientLogger,
      getDbClient,
      isDesktop: isDesktopFn,
      sqliteTransport,
      pageSize,
    });
    const mutations = _buildMutations({ clientLogger, getDbClient });
    return withQueryHooks(
      { ...baseClient, ...queries, ...mutations },
      {
        queryFns: objectKeys(queries),
        mutationFns: objectKeys(mutations),
      },
    );
  });
}

/**
 * Reads a dataset's found locations via ID-ordered keyset pages on web
 * Supabase or desktop SQLite, and places or clears manual locations.
 * Use it from dataset load pipelines and location review screens.
 */
export const GeocodedAddressClient = createGeocodedAddressClient();
