import { EditableDisplayText } from "@avandar/ui";
import { formatDate } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Skeleton } from "@mantine/core";
import { useEffect, useState } from "react";
import { AppViewHeader } from "@/components/layouts/AppView/AppViewHeader/AppViewHeader";
import { useDatasetSourceLabels } from "@/hooks/datasets/useDatasetSourceLabels";
import { DatasetMetaHeaderActions } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaHeaderActions";
import { DatasetSyncStatusPill } from "@/views/DataManagerApp/DatasetMetaView/DatasetSyncStatusPill/DatasetSyncStatusPill";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetCloudSyncControl } from "@/views/DataManagerApp/DatasetMetaView/useDatasetCloudSync/useDatasetCloudSync";
import type { DatasetMetaResult } from "@/views/DataManagerApp/DatasetMetaView/useDatasetMetaData";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  cloudSync: DatasetCloudSyncControl | undefined;
  datasetMeta: DatasetMetaResult | undefined;
  isLoadingDatasetMeta: boolean;
  numColumns: number | undefined;
  isUpdatePending: boolean;
  onSaveName: (newName: string) => void;
};

type UseHeaderFactsOptions = {
  dataset: Dataset.T;
  datasetMeta: DatasetMetaResult | undefined;
  isLoadingDatasetMeta: boolean;
  numColumns: number | undefined;
};

function useHeaderFacts(
  options: Readonly<UseHeaderFactsOptions>,
): ReadonlyArray<ReactNode | undefined> {
  const { dataset, datasetMeta, isLoadingDatasetMeta, numColumns } = options;
  const { t, i18n } = useLingui();
  const sourceLabels = useDatasetSourceLabels();
  const rowsFact =
    isLoadingDatasetMeta || datasetMeta === undefined ? (
      // A span, not the default div: the facts line is a paragraph, and a
      // block element inside it is invalid HTML.
      <Skeleton
        key="rows"
        component="span"
        height={12}
        width={72}
        display="inline-block"
      />
    ) : (
      t`${datasetMeta.rows.toLocaleString(i18n.locale)} rows`
    );

  return [
    sourceLabels[dataset.sourceType],
    rowsFact,
    numColumns === undefined ? undefined : t`${numColumns} columns`,
    t`Updated ${formatDate(dataset.updatedAt, { format: "MMM D, YYYY" })}`,
  ];
}

function useEditableDatasetName(dataset: Dataset.T) {
  const { t } = useLingui();
  const [datasetName, setDatasetName] = useState(dataset.name);
  useEffect(() => {
    setDatasetName(dataset.name);
  }, [dataset.id, dataset.name]);

  const trimmedLength = datasetName.trim().length;
  return {
    datasetName,
    setDatasetName,
    isSaveDisabled: trimmedLength < 2,
    nameError:
      trimmedLength > 0 && trimmedLength < 2
        ? t`Dataset name must be at least 2 characters.`
        : undefined,
    onCancel: () => {
      setDatasetName(dataset.name);
    },
  };
}

/**
 * Header band of `DatasetMetaView`: editable title, sync status pill,
 * identity facts, sharing status, and dataset actions menu.
 */
export function DatasetMetaHeader(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { dataset } = props;
  const editableName = useEditableDatasetName(dataset);
  const headerFacts = useHeaderFacts(props);

  return (
    <AppViewHeader
      title={
        <EditableDisplayText
          name={t`dataset name`}
          value={editableName.datasetName}
          onChange={editableName.setDatasetName}
          onSave={props.onSaveName}
          onCancel={editableName.onCancel}
          isSaving={props.isUpdatePending}
          isSaveDisabled={editableName.isSaveDisabled}
          minRows={1}
          maxRows={2}
          error={editableName.nameError}
          emptyDisplayText={t`Untitled dataset`}
          displayTextProps={{ fz: "inherit", fw: "inherit", m: 0 }}
          fz="inherit"
          fw="inherit"
        />
      }
      titleAccessory={
        props.cloudSync ? (
          <DatasetSyncStatusPill status={props.cloudSync.status} />
        ) : undefined
      }
      facts={headerFacts}
      actions={
        <DatasetMetaHeaderActions
          dataset={dataset}
          cloudSync={props.cloudSync}
        />
      }
    />
  );
}
