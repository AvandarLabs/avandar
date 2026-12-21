import { GeocodedAddressParsers } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { FiltersByColumn } from "@avandar/utils";

const GEOCODED_ADDRESS_PAGE_SIZE = 500;
const GEOCODED_ADDRESS_ORDER_BY = [{ column: "id", direction: "asc" }] as const;

type GeocodedAddressReads = {
  getPage: (params: {
    where: FiltersByColumn<GeocodedAddress.T<"DBRead">>;
    orderBy: ReadonlyArray<{
      column: keyof GeocodedAddress.T<"DBRead"> & string;
      direction: "asc" | "desc";
    }>;
    pageSize: number;
    pageNum: number;
  }) => Promise<{
    rows: GeocodedAddress.T[];
    totalPages: number;
    nextPage: number | undefined;
  }>;
};

type SetManualLocationParams = {
  datasetId: Dataset.Id;
  addressKey: string;
  addressText: string;
  latitude: number;
  longitude: number;
  matchedLabel: string | undefined;
};

// `getAllByDatasetId` reads through the generated `getPage`, which the
// desktop app serves from its local mirror. It reaches the client lazily so
// the query never imports the client it belongs to.
const geocodedAddressReads: GeocodedAddressReads = {
  getPage: async (params) => {
    return await GeocodedAddressClient.getPage(params);
  },
};

async function _readAllAddressPages(options: {
  datasetId: Dataset.Id;
  pageNum: number;
  byId: Map<GeocodedAddress.Id, GeocodedAddress.T>;
}): Promise<GeocodedAddress.T[]> {
  const page = await geocodedAddressReads.getPage({
    where: { dataset_id: { eq: options.datasetId } },
    orderBy: GEOCODED_ADDRESS_ORDER_BY,
    pageSize: GEOCODED_ADDRESS_PAGE_SIZE,
    pageNum: options.pageNum,
  });
  // `Map` keeps insertion order and drops overlapping rows at page edges.
  page.rows.forEach((row) => {
    options.byId.set(row.id, row);
  });
  if (
    page.rows.length === 0 ||
    page.nextPage === undefined ||
    page.nextPage >= page.totalPages
  ) {
    return [...options.byId.values()];
  }
  return await _readAllAddressPages({
    datasetId: options.datasetId,
    pageNum: page.nextPage,
    byId: options.byId,
  });
}

/**
 * Reads a dataset's found locations, and places or clears one by hand. The
 * load step reads them to fill the location columns, and the review screen
 * places the addresses a lookup missed or got wrong.
 */
export const GeocodedAddressClient = createUsableServiceClient(
  createRdbCrudClient({
    modelName: "GeocodedAddress",
    tableName: "datasets__geocoded_addresses",
    dbTablePrimaryKey: "id",
    parsers: GeocodedAddressParsers,
    queries: ({ clientLogger }) => {
      return {
        /** Every found location of the dataset, ordered by ID. */
        getAllByDatasetId: async (params: {
          datasetId: Dataset.Id;
        }): Promise<GeocodedAddress.T[]> => {
          const logger = clientLogger.appendName("getAllByDatasetId");
          logger.log("Reading found locations", {
            datasetId: params.datasetId,
          });
          return await _readAllAddressPages({
            datasetId: params.datasetId,
            pageNum: 0,
            byId: new Map(),
          });
        },
      };
    },
    mutations: ({ clientLogger, dbClient, parsers }) => {
      return {
        /**
         * Places one address by hand, replacing any lookup result for it,
         * and returns the saved location.
         */
        setManualLocation: async (
          params: SetManualLocationParams,
        ): Promise<GeocodedAddress.T> => {
          const logger = clientLogger.appendName("setManualLocation");
          logger.log("Placing a location by hand", {
            datasetId: params.datasetId,
          });
          const { data } = await dbClient
            .rpc("rpc_datasets__set_manual_location", {
              p_dataset_id: params.datasetId,
              p_address_key: params.addressKey,
              p_address_text: params.addressText,
              p_latitude: params.latitude,
              p_longitude: params.longitude,
              p_matched_label: params.matchedLabel ?? "",
            })
            .throwOnError();
          return parsers.fromDBReadToModelRead(data);
        },

        /**
         * Removes a hand-placed location, so the address is not located
         * yet. A lookup result for the same address is left as it is.
         */
        clearManualLocation: async (params: {
          datasetId: Dataset.Id;
          addressKey: string;
        }): Promise<void> => {
          const logger = clientLogger.appendName("clearManualLocation");
          logger.log("Clearing a location placed by hand", {
            datasetId: params.datasetId,
          });
          await dbClient
            .rpc("rpc_datasets__clear_manual_location", {
              p_dataset_id: params.datasetId,
              p_address_key: params.addressKey,
            })
            .throwOnError();
        },
      };
    },
  }),
  {
    queryFns: ["getAllByDatasetId"],
    mutationFns: ["setManualLocation", "clearManualLocation"],
  },
);
