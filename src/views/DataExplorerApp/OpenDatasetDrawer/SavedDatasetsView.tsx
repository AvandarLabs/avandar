import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Text, TextInput } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconSearch } from "@tabler/icons-react";
import css from "@/views/DataExplorerApp/OpenDatasetDrawer/OpenDatasetModal.module.css";
import { SavedDatasetsList } from "@/views/DataExplorerApp/OpenDatasetDrawer/SavedDatasetsList";
import { useSavedDatasetsState } from "@/views/DataExplorerApp/OpenDatasetDrawer/useSavedDatasetsState/useSavedDatasetsState";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { OpenDatasetInfo } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerAppState.types";

type Props = {
  onOpen: (info: OpenDatasetInfo, rawSql: string) => void;
};

/**
 * Returns localized labels keyed by dataset source type.
 * Use it, for example, to label source types in a saved-dataset picker.
 */
function useSourceTypeLabels(): Record<DatasetSource.SourceType, string> {
  const { t } = useLingui();
  return {
    csv_file: t`CSV`,
    xlsx_file: t`Excel`,
    pdf_file: t`PDF`,
    google_sheets: t`Google Sheets`,
    open_data: t`Open data`,
    postgres_table: t`Database`,
    virtual: t`Derived`,
  };
}

function useDeleteDatasetConfirmModal(
  onConfirmDelete: (dataset: Dataset.T) => void,
): (dataset: Dataset.T) => void {
  const { t } = useLingui();
  return (dataset: Dataset.T) => {
    modals.openConfirmModal({
      title: t`Delete dataset`,
      children: (
        <Text size="sm">
          <Trans>
            Are you sure you want to permanently delete{" "}
            <strong>{dataset.name}</strong>? This cannot be undone.
          </Trans>
        </Text>
      ),
      labels: { confirm: t`Delete`, cancel: t`Cancel` },
      confirmProps: { color: "red" },
      onConfirm: () => {
        onConfirmDelete(dataset);
      },
    });
  };
}

/**
 * Lists every saved dataset in the workspace. Opening a derived (virtual)
 * dataset runs its stored SQL; opening any other dataset runs
 * `SELECT * FROM "<datasetId>" LIMIT 100` so the user lands on the dataset's
 * raw rows in the Data Explorer canvas.
 */
export function SavedDatasetsView({ onOpen }: Props): JSX.Element {
  const { t } = useLingui();
  const sourceTypeLabels = useSourceTypeLabels();
  const state = useSavedDatasetsState(onOpen);
  const onDeleteClick = useDeleteDatasetConfirmModal(state.onConfirmDelete);

  return (
    <div className={css.savedPanel}>
      <TextInput
        placeholder={t`Search datasets...`}
        leftSection={<IconSearch size={16} />}
        value={state.search}
        onChange={(e) => {
          state.setSearch(e.currentTarget.value);
        }}
      />
      <SavedDatasetsList
        datasets={state.filtered}
        isLoading={state.isLoadingDatasets}
        isBusy={state.isBusy}
        selectedDatasetId={state.selectedDataset?.id}
        sourceTypeLabels={sourceTypeLabels}
        onSelect={state.setSelectedDatasetId}
        onDelete={onDeleteClick}
      />
      {state.selectedDataset ? (
        <Group className={css.footer} justify="flex-end">
          <Button loading={state.isBusy} onClick={state.onOpenSelected}>
            <Trans>Open {state.selectedDataset.name}</Trans>
          </Button>
        </Group>
      ) : null}
    </div>
  );
}
