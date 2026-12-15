import { Modal } from "@avandar/ui";
import { where } from "@avandar/utils";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack } from "@mantine/core";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { ALWAYS_REFETCH_ON_MOUNT } from "@/config/queryOptions.constants";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { ApplyToDatasetSelect } from "@/views/DataManagerApp/DataDictionaryView/ApplyToDatasetButton/ApplyToDatasetSelect";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { EditableDatasetOption } from "@/views/DataManagerApp/DataDictionaryView/ApplyToDatasetButton/ApplyToDatasetSelect";
import type { ReactNode } from "react";

type Props = {
  dictionary: DataDictionary.T;
  isOpen: boolean;
  onClose: () => void;
};

/** Opens the apply flow for a dataset with only one dictionary in use. */
function useOpenApplyFlow(
  dictionaryId: DataDictionary.Id,
): (datasetId: Dataset.Id) => void {
  const navigate = useNavigate();
  const workspace = useCurrentWorkspace();
  return (datasetId) => {
    const link = AppLinks.dataManagerApplyDictionaries({
      workspaceSlug: workspace.slug,
      datasetId,
    });
    navigate({
      to: link.to,
      params: link.params,
      search: { dictionaryId },
    });
  };
}

/**
 * The workspace's datasets the user can edit, as select options, read while
 * `isOpen`. The apply flow refuses any other dataset.
 */
function useEditableDatasetOptions(isOpen: boolean): {
  options: EditableDatasetOption[];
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
  const isLoading = isLoadingDatasets || isFetchingEditableIds;
  const editableIdSet = new Set(editableIds);
  const options = isLoading
    ? []
    : (datasets ?? [])
        .filter((dataset) => {
          return editableIdSet.has(dataset.id);
        })
        .map((dataset) => {
          return { value: dataset.id, label: dataset.name };
        });
  return { options, isLoading };
}

type UseEditableDatasetSelectionResult = {
  options: EditableDatasetOption[];
  isLoading: boolean;
  selectableDatasetId: Dataset.Id | undefined;
  setSelectedDatasetId: (datasetId: Dataset.Id | undefined) => void;
};

function useEditableDatasetSelection(
  isOpen: boolean,
): UseEditableDatasetSelectionResult {
  const { options, isLoading } = useEditableDatasetOptions(isOpen);
  const [selectedDatasetId, setSelectedDatasetId] = useState<
    Dataset.Id | undefined
  >(undefined);
  const selectableDatasetId = isLoading
    ? undefined
    : options.find((option) => {
        return option.value === selectedDatasetId;
      })?.value;
  return { options, isLoading, selectableDatasetId, setSelectedDatasetId };
}

/**
 * Picks the dataset to apply a dictionary to, then opens the apply flow for
 * it with only that dictionary in use.
 */
export function ApplyToDatasetModal({
  dictionary,
  isOpen,
  onClose,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const openApplyFlow = useOpenApplyFlow(dictionary.id);
  const { options, isLoading, selectableDatasetId, setSelectedDatasetId } =
    useEditableDatasetSelection(isOpen);
  const dictionaryName = dictionary.name;
  return (
    <Modal
      opened={isOpen}
      onClose={onClose}
      title={t`Apply ${dictionaryName} to a dataset`}
    >
      <Stack gap="md">
        <ApplyToDatasetSelect
          options={options}
          isLoading={isLoading}
          datasetId={selectableDatasetId}
          onChange={setSelectedDatasetId}
        />
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={onClose}>
            <Trans>Cancel</Trans>
          </Button>
          <Button
            disabled={selectableDatasetId === undefined}
            onClick={() => {
              if (selectableDatasetId !== undefined) {
                openApplyFlow(selectableDatasetId);
              }
            }}
          >
            <Trans>Continue</Trans>
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
