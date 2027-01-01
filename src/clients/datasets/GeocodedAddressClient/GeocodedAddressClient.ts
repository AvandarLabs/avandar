import { createServiceClient } from "@avandar/clients";
import { withLogger } from "@avandar/logger";
import { withQueryHooks } from "@avandar/query-hooks";
import { objectKeys } from "@avandar/utils";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { GeocodedAddressParsers } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
import { ipcSqliteTransport } from "$/RdbCrudClient/ipcSqliteTransport";
import { awaitSanitizedFoundLocationWebCall } from "./awaitSanitizedFoundLocationWebCall";
import { readAllFoundLocations } from "./readAllFoundLocations";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { Platform } from "$/platform/types/Platform.types";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { ServiceClient, SqliteTransport } from "@avandar/clients";
import type { ILogger, WithLogger } from "@avandar/logger";
import type { WithQueryHooks } from "@avandar/query-hooks";

const DEFAULT_PAGE_SIZE = 500;
const MAX_PAGE_SIZE = 1_000;

/**
 * Optional transport and platform overrides accepted by
 * `createGeocodedAddressClient`. Tests inject doubles here; app code uses
 * `GeocodedAddressClient` with defaults.
 */
export type CreateGeocodedAddressClientOptions = {
  getDbClient?: () => AvaSupabaseDBClient;
  isDesktop?: () => boolean;
  waitForPlatform?: () => Promise<Platform>;
  isOnline?: () => boolean;
  sqliteTransport?: SqliteTransport;
  pageSize?: number;
};

type SetManualLocationParams = {
  datasetId: Dataset.Id;
  addressKey: string;
  addressText: string;
  latitude: number;
  longitude: number;
  matchedLabel: string | undefined;
};

type BuildQueriesOptions = {
  clientLogger: ILogger;
  getDbClient: () => AvaSupabaseDBClient;
  waitForPlatform: () => Promise<Platform>;
  isOnline?: () => boolean;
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

type GeocodedAddressClientInstance = WithLogger<
  WithQueryHooks<
    IGeocodedAddressClient,
    keyof GeocodedAddressQueries,
    keyof GeocodedAddressMutations
  >
>;

function _buildPlatformWaiter(
  options: Readonly<{
    waitForPlatform?: () => Promise<Platform>;
    isDesktop?: () => boolean;
  }>,
): () => Promise<Platform> {
  if (options.waitForPlatform !== undefined) {
    return options.waitForPlatform;
  }
  const isDesktopFn = options.isDesktop;
  if (isDesktopFn !== undefined) {
    return async () => {
      return isDesktopFn() ? "desktop" : "web";
    };
  }
  return waitForPlatform;
}

function _buildQueries(
  options: Readonly<BuildQueriesOptions>,
): GeocodedAddressQueries {
  const {
    clientLogger,
    getDbClient,
    waitForPlatform: waitForPlatformFn,
    isOnline,
    sqliteTransport,
    pageSize,
  } = options;
  return {
    getAllByDatasetId: async ({ datasetId }) => {
      const logger = clientLogger.appendName("getAllByDatasetId");
      logger.log("Reading found locations", { datasetId });
      const rows = await readAllFoundLocations({
        datasetId,
        getDbClient,
        waitForPlatform: waitForPlatformFn,
        isOnline,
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
      const { data } = await awaitSanitizedFoundLocationWebCall({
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
      await awaitSanitizedFoundLocationWebCall({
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
  options?: Readonly<CreateGeocodedAddressClientOptions>,
): GeocodedAddressClientInstance {
  const {
    getDbClient = () => {
      return AvaSupabase.db();
    },
    isDesktop: isDesktopFn,
    waitForPlatform: waitForPlatformOption,
    isOnline,
    sqliteTransport = ipcSqliteTransport,
    pageSize = DEFAULT_PAGE_SIZE,
  } = options ?? {};
  _validatePageSize(pageSize);
  const waitForPlatformFn = _buildPlatformWaiter({
    waitForPlatform: waitForPlatformOption,
    isDesktop: isDesktopFn,
  });
  const baseClient = createServiceClient("GeocodedAddressClient");
  return withLogger(baseClient, (clientLogger) => {
    const queries = _buildQueries({
      clientLogger,
      getDbClient,
      waitForPlatform: waitForPlatformFn,
      isOnline,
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
