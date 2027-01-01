import { useMutation } from "@avandar/query-hooks";
import { propEq, where } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { useDebouncedValue } from "@mantine/hooks";
import { useMemo, useState } from "react";
import { match } from "ts-pattern";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { useNotifyDatasetDeleteError } from "@/hooks/datasets/useNotifyDatasetDeleteError/useNotifyDatasetDeleteError";
import { useNotifyDatasetUnavailable } from "@/hooks/datasets/useNotifyDatasetUnavailable";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { buildSelectAllPreviewSql } from "@/views/DataExplorerApp/OpenDatasetDrawer/buildSelectAllPreviewSql";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { OpenDatasetInfo } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";
import type { UseMutationResultTuple } from "@avandar/query-hooks";

type SavedDatasetsState = {
  search: string;
  setSearch: (value: string) => void;
  filtered: Dataset.T[];
  isLoadingDatasets: boolean;
  selectedDataset: Dataset.T | undefined;
  selectedDatasetId: Dataset.Id | undefined;
  setSelectedDatasetId: (datasetId: Dataset.Id | undefined) => void;
  isBusy: boolean;
  onOpenSelected: () => void;
  onConfirmDelete: (dataset: Dataset.T) => void;
};

function useOpenVirtualDatasetMutation(
  onOpen: (info: OpenDatasetInfo, rawSql: string) => void,
): UseMutationResultTuple<
  { dataset: Dataset.T; virtualDataset: VirtualDataset.T },
  Dataset.T,
  Error
> {
  const { t } = useLingui();
  return useMutation({
    mutationFn: async (dataset: Dataset.T) => {
      const virtualDataset = await VirtualDatasetClient.getOne(
        where("dataset_id", "eq", dataset.id),
      );
      if (!virtualDataset) {
        throw new Error(t`Could not load the dataset's SQL query.`);
      }
      return { dataset, virtualDataset };
    },
    onSuccess: ({
      dataset,
      virtualDataset,
    }: {
      dataset: Dataset.T;
      virtualDataset: VirtualDataset.T;
    }) => {
      // Virtual datasets open as their raw SQL.
      onOpen(
        {
          datasetId: dataset.id,
          name: dataset.name,
          sourceType: "virtual",
          virtualDatasetId: virtualDataset.id,
          seenDataset: dataset,
          seenVirtualDataset: virtualDataset,
        },
        virtualDataset.rawSql,
      );
    },
    onError: (error: Error) => {
      notifyError(error.message);
    },
  });
}

function useSavedDatasetQuery(search: string): {
  filtered: Dataset.T[];
  isLoadingDatasets: boolean;
} {
  const workspace = useCurrentWorkspace();
  const [debouncedSearch] = useDebouncedValue(search, 200);
  const [datasets, isLoadingDatasets] = DatasetClient.useGetAll({
    ...where("workspace_id", "eq", workspace.id),
    useQueryOptions: { enabled: true },
  });
  const filtered = useMemo(() => {
    return (datasets ?? []).filter((dataset) => {
      if (!debouncedSearch) {
        return true;
      }
      return dataset.name.toLowerCase().includes(debouncedSearch.toLowerCase());
    });
  }, [datasets, debouncedSearch]);
  return { filtered, isLoadingDatasets };
}

function useOpenSelectedDataset({
  selectedDataset,
  onOpen,
}: {
  selectedDataset: Dataset.T | undefined;
  onOpen: (info: OpenDatasetInfo, rawSql: string) => void;
}): { onOpenSelected: () => void; isLoadingVirtualDataset: boolean } {
  const [loadVirtualDataset, isLoadingVirtualDataset] =
    useOpenVirtualDatasetMutation(onOpen);

  const onOpenSelected = () => {
    if (!selectedDataset) {
      return;
    }
    match(selectedDataset.sourceType)
      .with("virtual", () => {
        loadVirtualDataset(selectedDataset);
      })
      .with(
        "csv_file",
        "xlsx_file",
        "pdf_file",
        "google_sheets",
        "open_data",
        "postgres_table",
        () => {
          onOpen(
            {
              datasetId: selectedDataset.id,
              name: selectedDataset.name,
              sourceType: selectedDataset.sourceType,
              seenDataset: selectedDataset,
            },
            buildSelectAllPreviewSql(selectedDataset.id),
          );
        },
      )
      .exhaustive();
  };

  return { onOpenSelected, isLoadingVirtualDataset };
}

function useDeleteSavedDataset(): ReturnType<
  typeof DatasetClient.useFullDelete
> {
  const { t } = useLingui();
  const notifyDeleteError = useNotifyDatasetDeleteError();
  const notifyUnavailable = useNotifyDatasetUnavailable();
  return DatasetClient.useFullDelete({
    queryToInvalidate: DatasetClient.QueryKeys.getAll(),
    onSuccess: ({ wasDeleted }) => {
      if (!wasDeleted) {
        notifyUnavailable();
        return;
      }
      notifySuccess(t`Dataset deleted.`);
    },
    onError: notifyDeleteError,
  });
}

/** Manages saved-dataset search, selection, opening, and deletion mutations. */
export function useSavedDatasetsState(
  onOpen: (info: OpenDatasetInfo, rawSql: string) => void,
): SavedDatasetsState {
  const [search, setSearch] = useState("");
  const [selectedDatasetId, setSelectedDatasetId] = useState<
    Dataset.Id | undefined
  >(undefined);
  const { filtered, isLoadingDatasets } = useSavedDatasetQuery(search);
  const selectedDataset = useMemo(() => {
    return selectedDatasetId
      ? filtered.find(propEq("id", selectedDatasetId))
      : undefined;
  }, [filtered, selectedDatasetId]);

  const [deleteDataset, isDeletingDataset] = useDeleteSavedDataset();
  const { onOpenSelected, isLoadingVirtualDataset } = useOpenSelectedDataset({
    selectedDataset,
    onOpen,
  });

  return {
    search,
    setSearch,
    filtered,
    isLoadingDatasets,
    selectedDataset,
    selectedDatasetId,
    setSelectedDatasetId,
    isBusy: isLoadingVirtualDataset || isDeletingDataset,
    onOpenSelected,
    onConfirmDelete: (dataset) => {
      deleteDataset({ from: dataset });
      if (selectedDatasetId === dataset.id) {
        setSelectedDatasetId(undefined);
      }
    },
  };
}
