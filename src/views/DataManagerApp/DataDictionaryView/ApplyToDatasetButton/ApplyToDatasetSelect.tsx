import { where } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Loader, Select } from "@mantine/core";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

type Props = {
  isOpen: boolean;
  datasetId: Dataset.Id | undefined;
  onChange: (datasetId: Dataset.Id | undefined) => void;
};

/**
 * The workspace's datasets the user can edit, as select options, read while
 * `isOpen`. The apply flow refuses any other dataset.
 */
function useEditableDatasetOptions(isOpen: boolean): {
  options: Array<{ value: Dataset.Id; label: string }>;
  isLoading: boolean;
} {
  const workspace = useCurrentWorkspace();
  const [datasets, isLoadingDatasets] = DatasetClient.useGetAll({
    ...where("workspace_id", "eq", workspace.id),
    useQueryOptions: { enabled: isOpen },
  });
  const [editableIds, isLoadingEditableIds, editableIdsQuery] =
    DatasetClient.useGetEditableIds({
      workspaceId: workspace.id,
      useQueryOptions: { ...ALWAYS_REFETCH_ON_MOUNT, enabled: isOpen },
    });
  const isFetchingEditableIds =
    isLoadingEditableIds || editableIdsQuery.isFetching;
  const editableIdSet = new Set(editableIds);
  const options = isFetchingEditableIds
    ? []
    : (datasets ?? [])
        .filter((dataset) => {
          return editableIdSet.has(dataset.id);
        })
        .map((dataset) => {
          return { value: dataset.id, label: dataset.name };
        });
  return { options, isLoading: isLoadingDatasets || isFetchingEditableIds };
}

/** A searchable list of the datasets the user can apply a dictionary to. */
export function ApplyToDatasetSelect({
  isOpen,
  datasetId,
  onChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { options, isLoading } = useEditableDatasetOptions(isOpen);
  const emptyMessage =
    options.length === 0
      ? t`You can't edit any dataset in this workspace`
      : t`No dataset has that name`;
  return (
    <Select
      label={t`Dataset`}
      data={options}
      value={datasetId ?? null}
      onChange={(value) => {
        onChange(
          options.find((option) => {
            return option.value === value;
          })?.value,
        );
      }}
      searchable
      disabled={isLoading}
      placeholder={isLoading ? t`Loading datasets…` : undefined}
      rightSection={isLoading ? <Loader size="xs" /> : undefined}
      nothingFoundMessage={isLoading ? undefined : emptyMessage}
    />
  );
}
