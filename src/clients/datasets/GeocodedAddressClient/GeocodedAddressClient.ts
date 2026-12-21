import { GeocodedAddressParsers } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { FiltersByColumn } from "@avandar/utils";

type GeocodedAddressReads = {
  getAll: (params: {
    where: FiltersByColumn<GeocodedAddress.T<"DBRead">>;
  }) => Promise<GeocodedAddress.T[]>;
};

type SetManualLocationParams = {
  datasetId: Dataset.Id;
  addressKey: string;
  addressText: string;
  latitude: number;
  longitude: number;
  matchedLabel: string | undefined;
};

// `getAllByDatasetId` reads through the generated `getAll`, which the
// desktop app serves from its local mirror. It reaches the client lazily so
// the query never imports the client it belongs to.
const geocodedAddressReads: GeocodedAddressReads = {
  getAll: async (params) => {
    return await GeocodedAddressClient.getAll(params);
  },
};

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
        /** Every found location of the dataset, in no particular order. */
        getAllByDatasetId: async (params: {
          datasetId: Dataset.Id;
        }): Promise<GeocodedAddress.T[]> => {
          const logger = clientLogger.appendName("getAllByDatasetId");
          logger.log("Reading found locations", params);
          return await geocodedAddressReads.getAll({
            where: { dataset_id: { eq: params.datasetId } },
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
