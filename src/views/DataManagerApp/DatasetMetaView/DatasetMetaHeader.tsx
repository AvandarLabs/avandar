import { EditableDisplayText } from "@avandar/ui";
import { formatDate } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { Skeleton } from "@mantine/core";
import { useEffect, useState } from "react";
import { AppViewHeader } from "@/components/layouts/AppView/AppViewHeader/AppViewHeader";
import { useDatasetSourceLabels } from "@/hooks/datasets/useDatasetSourceLabels";
import { DatasetMetaHeaderActions } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetaHeaderActions";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetSourceRecord } from "@/views/DataManagerApp/DatasetMetaView/DatasetSourceRail";
import type { DatasetMetaResult } from "@/views/DataManagerApp/DatasetMetaView/useDatasetMetaData";
import type { ReactNode } from "react";

type Props = {
  dataset: Dataset.T;
  source: DatasetSourceRecord | undefined;
  canToggleOfflineOnly: boolean;
  datasetMeta: DatasetMetaResult | undefined;
  isLoadingDatasetMeta: boolean;
  numColumns: number | undefined;
  isUpdatePending: boolean;
  onSaveName: (newName: string) => void;
};

function useHeaderFacts(
  options: Readonly<{
    dataset: Dataset.T;
    datasetMeta: DatasetMetaResult | undefined;
    isLoadingDatasetMeta: boolean;
    numColumns: number | undefined;
  }>,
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

function useEditableDatasetName(
  dataset: Dataset.T,
): readonly [string, (value: string) => void] {
  const [datasetName, setDatasetName] = useState(dataset.name);
  useEffect(() => {
    setDatasetName(dataset.name);
  }, [dataset.id, dataset.name]);
  return [datasetName, setDatasetName];
}

/**
 * Header band of `DatasetMetaView`: editable title, identity facts, sharing
 * status, offline toggle, share button, and dataset actions menu.
 */
export function DatasetMetaHeader(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const { dataset } = props;
  const [datasetName, setDatasetName] = useEditableDatasetName(dataset);
  const headerFacts = useHeaderFacts(props);
  const nameError =
    datasetName.trim().length > 0 && datasetName.trim().length < 2
      ? t`Dataset name must be at least 2 characters.`
      : undefined;

  return (
    <AppViewHeader
      title={
        <EditableDisplayText
          name={t`dataset name`}
          value={datasetName}
          onChange={setDatasetName}
          onSave={props.onSaveName}
          onCancel={() => {
            setDatasetName(dataset.name);
          }}
          isSaving={props.isUpdatePending}
          isSaveDisabled={datasetName.trim().length < 2}
          minRows={1}
          maxRows={2}
          error={nameError}
          emptyDisplayText={t`Untitled dataset`}
          displayTextProps={{ fz: "inherit", fw: "inherit", m: 0 }}
          fz="inherit"
          fw="inherit"
        />
      }
      facts={headerFacts}
      actions={
        <DatasetMetaHeaderActions
          dataset={dataset}
          source={props.source}
          canToggleOfflineOnly={props.canToggleOfflineOnly}
        />
      }
    />
  );
}
