import { prop, where } from "@avandar/utils";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useSyncExternalStore } from "react";
import { DictionaryMatch } from "$/models/dataDictionaries/DictionaryMatch/DictionaryMatch";
import { DictionaryBindingClient } from "@/clients/dataDictionaries/DictionaryBindingClient";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { LocationReadScopeGuard } from "@/lib/datasetLocations/LocationReadScopeGuard/LocationReadScopeGuard";
import { getDictionaryTargetColumns } from "@/views/DataManagerApp/ApplyDictionariesView/getDictionaryTargetColumns/getDictionaryTargetColumns";
import { useWorkspaceDictionaryContents } from "@/views/DataManagerApp/ApplyDictionariesView/useWorkspaceDictionaryContents";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { WorkspaceDictionaryContents } from "@/views/DataManagerApp/ApplyDictionariesView/useWorkspaceDictionaryContents";

/** Everything the apply flow reads before matching. */
export type ApplyDictionariesData = WorkspaceDictionaryContents & {
  dataset: Dataset.T | undefined;
  /**
   * In the dataset's column order, without keep-original copies or bound
   * location output columns. Undefined while loading.
   */
  columns: readonly DatasetColumn.T[] | undefined;
  existingBindings: readonly DictionaryBinding.T[];
  /** Every entry of every dictionary, ready to match. */
  matchEntries: readonly DictionaryMatch.Entry[];
};

const NO_BINDINGS: readonly DictionaryBinding.T[] = [];

type UseDatasetWithBindingsResult = {
  dataset: Dataset.T | undefined;
  columns: readonly DatasetColumn.T[] | undefined;
  existingBindings: readonly DictionaryBinding.T[];
  isLoading: boolean;
  hasLoadFailed: boolean;
};

function _filterBindingsForColumns(
  options: Readonly<{
    columns: readonly DatasetColumn.T[] | undefined;
    bindings: readonly DictionaryBinding.T[] | undefined;
  }>,
): readonly DictionaryBinding.T[] {
  const { columns, bindings } = options;
  if (columns === undefined || bindings === undefined) {
    return NO_BINDINGS;
  }
  const targetColumnIds = new Set(columns.map(prop("id")));
  return bindings.filter((binding) => {
    return targetColumnIds.has(binding.datasetColumnId);
  });
}

function useLocationScopeSubscription(
  options: Readonly<{ workspaceId: Workspace.Id; datasetId: Dataset.Id }>,
): void {
  const getSnapshot = (): string | undefined => {
    return LocationReadScopeGuard.getToken(options);
  };
  useSyncExternalStore(LocationReadScope.subscribe, getSnapshot, getSnapshot);
}

/** One dataset, its target columns in order, and its bindings. */
function useDatasetWithBindings(
  options: Readonly<{ datasetId: Dataset.Id; workspaceId: Workspace.Id }>,
): UseDatasetWithBindingsResult {
  const { datasetId, workspaceId } = options;
  useLocationScopeSubscription({ workspaceId, datasetId });
  const ofDataset = {
    ...where("dataset_id", "eq", datasetId),
    useQueryOptions: ALWAYS_REFETCH_ON_MOUNT,
  };
  const [dataset, , datasetQuery] = DatasetClient.useGetById({ id: datasetId });
  const [columns, , columnsQuery] = DatasetColumnClient.useGetAll(ofDataset);
  const [bindings, , bindingsQuery] =
    DictionaryBindingClient.useGetAll(ofDataset);
  const locationQuery = useQuery({
    ...CatalogReads.getGeocodingBindingQuery(datasetId),
    ...ALWAYS_REFETCH_ON_MOUNT,
  });
  const locationSettings = locationQuery.isError
    ? undefined
    : locationQuery.data;
  const sortedColumns = useMemo(() => {
    return getDictionaryTargetColumns({ columns, locationSettings });
  }, [columns, locationSettings]);
  const existingBindings = useMemo(() => {
    return _filterBindingsForColumns({ columns: sortedColumns, bindings });
  }, [sortedColumns, bindings]);
  return {
    dataset,
    columns: sortedColumns,
    existingBindings,
    isLoading:
      !dataset || !columns || !bindings || locationSettings === undefined,
    hasLoadFailed:
      locationQuery.isError ||
      [datasetQuery, columnsQuery, bindingsQuery].some((query) => {
        return query.isLoadingError;
      }),
  };
}

/** Every entry of every dictionary, ready to match, built once per change. */
function useMatchEntries(
  contents: Readonly<WorkspaceDictionaryContents>,
): readonly DictionaryMatch.Entry[] {
  const { dictionaries, entries, codeLists, codings } = contents;
  return useMemo(() => {
    return DictionaryMatch.toMatchEntries({
      dictionaries,
      entries,
      codeLists,
      codings,
    });
  }, [dictionaries, entries, codeLists, codings]);
}

/**
 * Loads one dataset, its columns, its current bindings, and every
 * dictionary in the workspace, for the apply flow. Bindings refetch on
 * mount, since this flow is what changes them. The result is one object
 * per change of what it holds, so the flow's memos and its first-selection
 * effect do not rerun on every render.
 */
export function useApplyDictionariesData(
  datasetId: Dataset.Id,
): ApplyDictionariesData {
  const workspace = useCurrentWorkspace();
  const own = useDatasetWithBindings({ datasetId, workspaceId: workspace.id });
  const contents = useWorkspaceDictionaryContents(workspace.id);
  const { dictionaries, entries, codeLists, codings } = contents;
  const matchEntries = useMatchEntries(contents);
  const { dataset, columns, existingBindings } = own;
  const isLoading = contents.isLoading || own.isLoading;
  const hasLoadFailed = contents.hasLoadFailed || own.hasLoadFailed;
  return useMemo(() => {
    return {
      dictionaries,
      entries,
      codeLists,
      codings,
      matchEntries,
      dataset,
      columns,
      existingBindings,
      isLoading,
      hasLoadFailed,
    };
  }, [
    dictionaries,
    entries,
    codeLists,
    codings,
    matchEntries,
    dataset,
    columns,
    existingBindings,
    isLoading,
    hasLoadFailed,
  ]);
}
