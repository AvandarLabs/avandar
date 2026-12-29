import { DictionaryBindingParsers } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import { createRdbCrudClient } from "$/RdbCrudClient/createRdbCrudClient";
import { createUsableServiceClient } from "@/utils/createUsableServiceClient";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { ILogger } from "@avandar/logger";

/** What every apply sends: the bindings, and pairs to add to code lists. */
type ApplyRequest = Readonly<{
  bindings: readonly DictionaryBinding.Input[];
  addedPairs: readonly DictionaryBinding.AddedPair[];
}>;

function _overrideToRpcArg(override: DictionaryBinding.ValueOverride) {
  return override.action === "map"
    ? { value: override.value, action: override.action, code: override.code }
    : { value: override.value, action: override.action };
}

function _bindingToRpcArg(binding: DictionaryBinding.Input) {
  return {
    dataset_column_id: binding.datasetColumnId,
    dictionary_id: binding.dictionaryId,
    entry_id: binding.entryId,
    code_list_id: binding.codeListId ?? null,
    mode: binding.mode,
    direction: binding.direction,
    keeps_original: binding.keepsOriginal,
    value_overrides: binding.valueOverrides.map(_overrideToRpcArg),
    is_pinned: binding.isPinned,
  };
}

function _addedPairToRpcArg(pair: DictionaryBinding.AddedPair) {
  return { code_list_id: pair.codeListId, code: pair.code, label: pair.label };
}

function _toRpcArgs(request: ApplyRequest) {
  return {
    p_bindings: request.bindings.map(_bindingToRpcArg),
    p_added_pairs: request.addedPairs.map(_addedPairToRpcArg),
  };
}

type DictionaryBindingDeps = {
  clientLogger: ILogger;
  dbClient: AvaSupabaseDBClient;
};

async function _applyToDataset(
  options: DictionaryBindingDeps &
    ApplyRequest &
    Readonly<{ datasetId: Dataset.Id }>,
): Promise<number> {
  const { clientLogger, dbClient } = options;
  clientLogger.appendName("applyToDataset").log("Applying", {
    datasetId: options.datasetId,
    bindingCount: options.bindings.length,
    addedPairCount: options.addedPairs.length,
  });
  const { data } = await dbClient
    .rpc("rpc_dataset_columns__apply_dictionaries", {
      p_dataset_id: options.datasetId,
      ..._toRpcArgs(options),
    })
    .throwOnError();
  return data;
}

async function _applyAsLinkedDataset(
  options: DictionaryBindingDeps &
    ApplyRequest &
    Readonly<{
      sourceDatasetId: Dataset.Id;
      linkedDatasetId: Dataset.Id;
      linkedDatasetName: string;
    }>,
): Promise<Dataset.Id> {
  const { clientLogger, dbClient } = options;
  clientLogger.appendName("applyAsLinkedDataset").log("Linking", {
    sourceDatasetId: options.sourceDatasetId,
    linkedDatasetId: options.linkedDatasetId,
    bindingCount: options.bindings.length,
  });
  const { data } = await dbClient
    .rpc("rpc_dataset_columns__apply_dictionaries_as_linked_dataset", {
      p_source_dataset_id: options.sourceDatasetId,
      p_linked_dataset_id: options.linkedDatasetId,
      p_linked_dataset_name: options.linkedDatasetName,
      ..._toRpcArgs(options),
    })
    .throwOnError();
  return data as Dataset.Id;
}

async function _reapplyDictionary(
  options: DictionaryBindingDeps &
    Readonly<{
      datasetId: Dataset.Id;
      dictionaryId: DataDictionary.Id;
    }>,
): Promise<number> {
  const { clientLogger, dbClient } = options;
  const logger = clientLogger.appendName("reapplyDictionary");
  logger.log("Re-applying a dictionary", {
    datasetId: options.datasetId,
    dictionaryId: options.dictionaryId,
  });
  const { data } = await dbClient
    .rpc("rpc_dataset_columns__reapply_dictionary", {
      p_dataset_id: options.datasetId,
      p_dictionary_id: options.dictionaryId,
    })
    .throwOnError();
  return data;
}

/**
 * Reads the dictionary bindings of dataset columns. Writes replace a
 * dataset's bindings whole in one call: `applyToDataset` in place, and
 * `applyAsLinkedDataset` through a new linked dataset. Bindings are never
 * written row by row, so a dataset never holds half of an apply.
 * `reapplyDictionary` re-pins a dataset converted in place to a
 * dictionary's current version.
 */
export const DictionaryBindingClient = createUsableServiceClient(
  createRdbCrudClient({
    modelName: "DictionaryBinding",
    tableName: "dataset_columns__dictionary_bindings",
    dbTablePrimaryKey: "id",
    parsers: DictionaryBindingParsers,
    mutations: (deps) => {
      return {
        applyToDataset: (
          options: ApplyRequest & Readonly<{ datasetId: Dataset.Id }>,
        ) => {
          return _applyToDataset({ ...deps, ...options });
        },
        applyAsLinkedDataset: (
          options: ApplyRequest &
            Readonly<{
              sourceDatasetId: Dataset.Id;
              linkedDatasetId: Dataset.Id;
              linkedDatasetName: string;
            }>,
        ) => {
          return _applyAsLinkedDataset({ ...deps, ...options });
        },
        reapplyDictionary: (
          options: Readonly<{
            datasetId: Dataset.Id;
            dictionaryId: DataDictionary.Id;
          }>,
        ) => {
          return _reapplyDictionary({ ...deps, ...options });
        },
      };
    },
  }),
  {
    mutationFns: [
      "applyToDataset",
      "applyAsLinkedDataset",
      "reapplyDictionary",
    ],
  },
);
