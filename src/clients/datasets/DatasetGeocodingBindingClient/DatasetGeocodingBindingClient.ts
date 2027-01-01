import { getSupabaseApiKey } from "$/env/getSupabaseApiKey";
import { DatasetGeocodingBindingParsers } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";

/**
 * Creates the `fetch` of one save that can still be stopped while it waits
 * for the session. The database client's own `fetch` waits for the session
 * too, but sends as soon as it has it.
 */
function _createStoppableFetch(
  options: Readonly<{
    auth: Pick<AvaSupabaseDBClient["auth"], "getSession">;
    canSend: (sessionUserId: string) => boolean;
  }>,
): typeof fetch {
  const { auth, canSend } = options;
  return async (input, init) => {
    const { session } = (await auth.getSession()).data;
    if (session === null || !canSend(session.user.id)) {
      throw new Error("The location settings were not sent");
    }
    const headers = new Headers(init?.headers);
    headers.set("apikey", getSupabaseApiKey());
    headers.set("Authorization", `Bearer ${session.access_token}`);
    return fetch(input, { ...init, headers });
  };
}

/**
 * Reads and saves how a dataset's addresses are read to find their
 * locations. The flow that finds locations saves the settings before a run;
 * the load step and the dataset page read them.
 */
export const DatasetGeocodingBindingClient = createUsableServiceClient(
  createRdbCrudClient({
    modelName: "DatasetGeocodingBinding",
    tableName: "datasets__geocoding_bindings",
    dbTablePrimaryKey: "id",
    parsers: DatasetGeocodingBindingParsers,
    queries: ({ clientLogger }) => {
      return {
        /** The dataset's location settings, or undefined when it has none. */
        getByDatasetId: async (
          params: Readonly<{
            datasetId: Dataset.Id;
          }>,
        ): Promise<DatasetGeocodingBinding.T | undefined> => {
          const logger = clientLogger.appendName("getByDatasetId");
          logger.log("Reading location settings", params);
          // Call `getOne` on the finished client so the desktop app can
          // serve this read from its local mirror.
          return await DatasetGeocodingBindingClient.getOne({
            where: { dataset_id: { eq: params.datasetId } },
          });
        },
      };
    },
    mutations: ({ clientLogger, dbClient, parsers }) => {
      type SaveOptions = {
        datasetId: Dataset.Id;
        addressColumnIds: readonly DatasetColumn.Id[];
        countryCode: string;
        language: string;
        canSend?: (sessionUserId: string) => boolean;
      };

      return {
        /**
         * Saves the dataset's location settings and returns them. The first
         * save adds the three location columns. A save that changes the
         * address columns or the country deletes the found locations.
         *
         * The request waits for the session before it is sent. Pass `canSend`
         * when what the person agreed to can end in that time. It is asked
         * right before the request is sent, with the ID of the person whose
         * session would sign it, and the save rejects without sending
         * anything when it returns false.
         */
        save: async (
          params: Readonly<SaveOptions>,
        ): Promise<DatasetGeocodingBinding.T> => {
          const { canSend } = params;
          const logger = clientLogger.appendName("save");
          logger.log("Saving location settings", {
            datasetId: params.datasetId,
            addressColumnCount: params.addressColumnIds.length,
          });
          // `schema` returns a new client, so its `fetch` serves this save
          // only.
          const saveClient = dbClient.schema("public");
          if (canSend !== undefined) {
            saveClient.fetch = _createStoppableFetch({
              auth: dbClient.auth,
              canSend,
            });
          }
          const { data } = await saveClient
            .rpc("rpc_datasets__save_geocoding_binding", {
              p_dataset_id: params.datasetId,
              p_address_column_ids: [...params.addressColumnIds],
              p_country_code: params.countryCode,
              p_language: params.language,
            })
            .throwOnError();
          return parsers.fromDBReadToModelRead(data);
        },
      };
    },
  }),
  {
    queryFns: ["getByDatasetId"],
    mutationFns: ["save"],
  },
);
