import { where } from "@avandar/utils";
import { z } from "zod";
import { CrosswalkParsers } from "$/models/crosswalks/Crosswalk/Crosswalk";
import {
  CrosswalkMapping,
  CrosswalkMappingParsers,
} from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { CrosswalkMappingClient } from "@/clients/crosswalks/CrosswalkMappingClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";
import type { Crosswalk } from "$/models/crosswalks/Crosswalk/Crosswalk";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";

type SavePayload = Crosswalk.SavePayload;
type CombinePayload = Crosswalk.CombinePayload;

function _settingsToRpcArg(settings: SavePayload["settings"]) {
  return {
    name: settings.name,
    description: settings.description ?? null,
    codes_output_as: settings.codesOutputAs,
    adds_source_column: settings.addsSourceColumn,
  };
}

function _columnToRpcArg(column: SavePayload["columns"][number]) {
  return {
    id: column.id,
    name: column.name,
    position: column.position,
    data_type: column.dataType,
    entry_id: column.entryId ?? null,
  };
}

function _layoutToRpcArg(layout: SavePayload["layouts"][number]) {
  return {
    id: layout.id,
    signature: layout.signature,
    column_names: [...layout.columnNames],
    is_reference: layout.isReference,
    status: layout.status,
  };
}

function _mappingToRpcArg(mapping: SavePayload["mappings"][number]) {
  return {
    id: mapping.id,
    layout_id: mapping.layoutId,
    column_id: mapping.columnId,
    fill: CrosswalkMapping.fillToDBJson(mapping.fill),
    status: mapping.status,
    confidence: mapping.confidence ?? null,
    reason: mapping.reason ?? null,
  };
}

function _toSaveRpcArgs(payload: SavePayload) {
  return {
    p_crosswalk_id: payload.crosswalkId,
    p_settings: _settingsToRpcArg(payload.settings),
    p_columns: payload.columns.map(_columnToRpcArg),
    p_layouts: payload.layouts.map(_layoutToRpcArg),
    p_datasets: payload.datasets.map((membership) => {
      return {
        dataset_id: membership.datasetId,
        layout_id: membership.layoutId,
      };
    }),
    p_mappings: payload.mappings.map(_mappingToRpcArg),
  };
}

function _toCombineRpcArgs(payload: CombinePayload) {
  return {
    p_crosswalk_id: payload.crosswalkId,
    p_dataset_id: payload.datasetId,
    p_dataset_name: payload.datasetName,
    p_raw_sql: payload.rawSql,
    p_columns: payload.columns.map((column) => {
      return { name: column.name, data_type: column.dataType };
    }),
    p_bindings: payload.bindings.map((binding) => {
      return {
        column_name: binding.columnName,
        dictionary_id: binding.dictionaryId,
        entry_id: binding.entryId,
        code_list_id: binding.codeListId,
        direction: binding.direction,
      };
    }),
    p_compiled_code_lists: payload.compiledCodeLists.map((list) => {
      return { code_list_id: list.codeListId, fingerprint: list.fingerprint };
    }),
  };
}

/**
 * Reads, creates, renames, and deletes crosswalks. A crosswalk's columns,
 * layouts, memberships, and mappings are saved whole through
 * `saveContents`, never row by row, and its combined dataset is created or
 * updated through `saveCombinedDataset`.
 */
export const CrosswalkClient = createUsableServiceClient(
  createRdbCrudClient({
    modelName: "Crosswalk",
    tableName: "crosswalks",
    dbTablePrimaryKey: "id",
    parsers: CrosswalkParsers,
    queries: ({ dbClient }) => {
      return {
        /**
         * Reads the mappings the user can open for one crosswalk. The desktop
         * shell reads its local copy so the crosswalk can open offline.
         */
        listMappings: async (params: {
          crosswalkId: Crosswalk.Id;
        }): Promise<CrosswalkMapping.T[]> => {
          const { crosswalkId } = params;
          if ((await waitForPlatform()) === "desktop") {
            return await CrosswalkMappingClient.getAll(
              where("crosswalk_id", "eq", crosswalkId),
            );
          }
          const { data } = await dbClient
            .rpc("rpc_crosswalks__list_mappings", {
              p_crosswalk_id: crosswalkId,
            })
            .throwOnError();
          const rows = z
            .array(CrosswalkMappingParsers.DBReadSchema)
            .parse(data);
          return rows.map(CrosswalkMappingParsers.fromDBReadToModelRead);
        },

        /**
         * Whether a dataset in a layout that is not skipped is one the caller
         * cannot open. Only a crosswalk editor can ask. Such a crosswalk
         * cannot be combined by this caller, since the combined dataset
         * would leave that dataset out.
         */
        hasUnreadableDatasets: async (params: {
          crosswalkId: Crosswalk.Id;
        }): Promise<boolean> => {
          const { data } = await dbClient
            .rpc("rpc_crosswalks__has_unreadable_datasets", {
              p_crosswalk_id: params.crosswalkId,
            })
            .throwOnError();
          return data === true;
        },

        /**
         * How many of the crosswalk's layouts hold only datasets the caller
         * cannot open. Only a crosswalk editor can ask. Use it to say such
         * layouts exist and keep what they depend on locked, for example the
         * reference layout. Never names the layouts or their columns.
         */
        countHiddenLayouts: async (params: {
          crosswalkId: Crosswalk.Id;
        }): Promise<number> => {
          const { data } = await dbClient
            .rpc("rpc_crosswalks__count_hidden_layouts", {
              p_crosswalk_id: params.crosswalkId,
            })
            .throwOnError();
          return data ?? 0;
        },
      };
    },
    mutations: ({ clientLogger, dbClient }) => {
      return {
        /**
         * Replaces one crosswalk's settings, columns, layouts, memberships,
         * and mappings in one transaction. Returns which submitted layouts
         * became hidden and the new count. A refusal rejects with the RPC's
         * `hint`, which `Crosswalk.toSaveErrorHint` reads.
         */
        saveContents: async (payload: SavePayload) => {
          clientLogger.appendName("saveContents").log("Saving crosswalk", {
            crosswalkId: payload.crosswalkId,
            layoutCount: payload.layouts.length,
            mappingCount: payload.mappings.length,
          });
          const { data } = await dbClient
            .rpc("rpc_crosswalks__save", _toSaveRpcArgs(payload))
            .throwOnError();
          const visibility = data?.[0];
          return {
            hiddenLayoutCount: visibility?.hidden_layout_count,
            hiddenLayoutIds: visibility?.hidden_layout_ids ?? [],
          };
        },

        /**
         * Creates the crosswalk's combined dataset, or updates it when the
         * crosswalk already has one, and returns its id. A refusal rejects
         * with the RPC's `hint`; read it with `Crosswalk.toCombineErrorHint`.
         */
        saveCombinedDataset: async (
          payload: CombinePayload,
        ): Promise<Dataset.Id> => {
          clientLogger
            .appendName("saveCombinedDataset")
            .log("Saving combined dataset", {
              crosswalkId: payload.crosswalkId,
              datasetId: payload.datasetId,
              columnCount: payload.columns.length,
            });
          const { data } = await dbClient
            .rpc(
              "rpc_crosswalks__save_combined_dataset",
              _toCombineRpcArgs(payload),
            )
            .throwOnError();
          return data as Dataset.Id;
        },
      };
    },
  }),
  {
    queryFns: ["listMappings", "hasUnreadableDatasets", "countHiddenLayouts"],
    mutationFns: ["saveContents", "saveCombinedDataset"],
  },
);
