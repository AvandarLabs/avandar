import { Trans, useLingui } from "@lingui/react/macro";
import { Group, Loader, Text } from "@mantine/core";
import css from "@/views/DataExplorerApp/OpenDatasetDrawer/OpenDatasetModal.module.css";
import { SavedDatasetRow } from "@/views/DataExplorerApp/OpenDatasetDrawer/SavedDatasetRow";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetSource } from "$/models/datasets/DatasetSource/DatasetSource";
import type { ReactNode } from "react";

type Props = {
  datasets: readonly Dataset.T[];
  isLoading: boolean;
  isBusy: boolean;
  selectedDatasetId: Dataset.Id | undefined;
  sourceTypeLabels: Readonly<Record<DatasetSource.SourceType, string>>;
  onSelect: (datasetId: Dataset.Id) => void;
  onDelete: (dataset: Dataset.T) => void;
};

/** Renders loading, empty, or listbox state for saved workspace datasets. */
export function SavedDatasetsList(props: Props): ReactNode {
  const { t } = useLingui();

  if (props.isLoading) {
    return (
      <Group justify="center" py="lg">
        <Loader size="sm" />
      </Group>
    );
  }

  if (props.datasets.length === 0) {
    return (
      <Text c="dimmed" size="sm" className={css.emptyState}>
        <Trans>No saved datasets found.</Trans>
      </Text>
    );
  }

  return (
    <div role="listbox" aria-label={t`Saved datasets`} className={css.list}>
      {props.datasets.map((dataset) => {
        return (
          <SavedDatasetRow
            key={dataset.id}
            dataset={dataset}
            sourceTypeLabel={
              props.sourceTypeLabels[dataset.sourceType] ?? dataset.sourceType
            }
            isSelected={dataset.id === props.selectedDatasetId}
            isBusy={props.isBusy}
            onSelect={() => {
              props.onSelect(dataset.id);
            }}
            onDelete={() => {
              props.onDelete(dataset);
            }}
          />
        );
      })}
    </div>
  );
}
