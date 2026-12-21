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
import type { ServiceClient, SqliteTransport } from "@avandar/clients";
import type { ILogger, WithLogger } from "@avandar/logger";
import type { WithQueryHooks } from "@avandar/query-hooks";

const DEFAULT_PAGE_SIZE = 500;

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
  getDbClient: () => ReturnType<typeof AvaSupabase.db>;
  sqliteTransport: SqliteTransport;
  datasetId: Dataset.Id;
  lastId: GeocodedAddress.Id | undefined;
  pageSize: number;
};

type ReadAllFoundLocationsOptions = {
  datasetId: Dataset.Id;
  getDbClient: () => ReturnType<typeof AvaSupabase.db>;
  isDesktop: () => boolean;
  sqliteTransport: SqliteTransport;
  pageSize: number;
};

type BuildQueriesOptions = {
  clientLogger: ILogger;
  getDbClient: () => ReturnType<typeof AvaSupabase.db>;
  isDesktop: () => boolean;
  sqliteTransport: SqliteTransport;
  pageSize: number;
};

type GeocodedAddressQueries = {
  /** Every found location of the dataset, ordered by ID. */
  getAllByDatasetId: (params: {
    datasetId: Dataset.Id;
  }) => Promise<GeocodedAddress.T[]>;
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

async function _readWebFoundLocationPage(
  options: Readonly<{
    getDbClient: () => ReturnType<typeof AvaSupabase.db>;
    datasetId: Dataset.Id;
    lastId: GeocodedAddress.Id | undefined;
    pageSize: number;
  }>,
): Promise<ReadonlyArray<Record<string, unknown>>> {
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
  const { data } = await pageQuery.limit(options.pageSize).throwOnError();
  return data ?? [];
}

async function _readDesktopFoundLocationPage(
  options: Readonly<{
    sqliteTransport: SqliteTransport;
    datasetId: Dataset.Id;
    lastId: GeocodedAddress.Id | undefined;
    pageSize: number;
  }>,
): Promise<ReadonlyArray<Record<string, unknown>>> {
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
): Promise<ReadonlyArray<Record<string, unknown>>> {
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

async function _readAllFoundLocations(
  options: Readonly<ReadAllFoundLocationsOptions>,
): Promise<GeocodedAddress.T[]> {
  const {
    datasetId,
    getDbClient,
    isDesktop: isDesktopFn,
    sqliteTransport,
    pageSize,
  } = options;
  const useDesktop = isDesktopFn();
  const byId = new Map<GeocodedAddress.Id, GeocodedAddress.T>();
  let lastId: GeocodedAddress.Id | undefined;

  // Keyset cursor loop: stops once a page returns fewer than `pageSize` rows.
  for (;;) {
    const rawRows = await _readFoundLocationPage({
      useDesktop,
      getDbClient,
      sqliteTransport,
      datasetId,
      lastId,
      pageSize,
    });
    const parsedRows = rawRows.map((rawRow) => {
      return GeocodedAddressParsers.fromDBReadToModelRead(
        rawRow as GeocodedAddress.T<"DBRead">,
      );
    });
    parsedRows.forEach((row) => {
      byId.set(row.id, row);
    });
    if (rawRows.length < pageSize) {
      return [...byId.values()];
    }
    const pageLastId = parsedRows.at(-1)?.id;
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
    getDbClient: () => ReturnType<typeof AvaSupabase.db>;
  }>,
): GeocodedAddressMutations {
  const { clientLogger, getDbClient } = options;
  return {
    setManualLocation: async (params) => {
      const logger = clientLogger.appendName("setManualLocation");
      logger.log("Placing a location by hand", {
        datasetId: params.datasetId,
      });
      const { data } = await getDbClient()
        .rpc("rpc_datasets__set_manual_location", {
          p_dataset_id: params.datasetId,
          p_address_key: params.addressKey,
          p_address_text: params.addressText,
          p_latitude: params.latitude,
          p_longitude: params.longitude,
          p_matched_label: params.matchedLabel ?? "",
        })
        .throwOnError();
      return GeocodedAddressParsers.fromDBReadToModelRead(data);
    },
    clearManualLocation: async (params) => {
      const logger = clientLogger.appendName("clearManualLocation");
      logger.log("Clearing a location placed by hand", {
        datasetId: params.datasetId,
      });
      await getDbClient()
        .rpc("rpc_datasets__clear_manual_location", {
          p_dataset_id: params.datasetId,
          p_address_key: params.addressKey,
        })
        .throwOnError();
    },
  };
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
    getDbClient?: () => ReturnType<typeof AvaSupabase.db>;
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
  if (!Number.isInteger(pageSize) || pageSize <= 0) {
    throw new Error("pageSize must be a positive integer");
  }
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
