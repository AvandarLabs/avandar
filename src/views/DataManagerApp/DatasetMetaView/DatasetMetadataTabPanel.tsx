import { EditableDisplayText } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Box, Stack } from "@mantine/core";
import { useEffect, useState } from "react";
import { GlobalAppConfig } from "$/config/GlobalAppConfig";
import { DatasetPreviewSection } from "@/components/DatasetPreviewSection/DatasetPreviewSection";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { DatasetMetadataList } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetadataList";
import type { DatasetMetaData } from "@/views/DataManagerApp/DatasetMetaView/useDatasetMetaData";
import type { ReactNode } from "react";

type Props = {
  data: DatasetMetaData;
};

function useEditableDescription(data: DatasetMetaData): {
  description: string;
  setDescription: (nextValue: string) => void;
  onSave: (newDescription: string) => void;
  onCancel: () => void;
} {
  const dataset = data.datasetWithColumnsAndSource;
  const [description, setDescription] = useState(dataset.description ?? "");
  useEffect(() => {
    setDescription(dataset.description ?? "");
  }, [dataset.description, dataset.id]);

  return {
    description,
    setDescription,
    onSave: (newDescription) => {
      data.updateDataset({
        id: dataset.id,
        data: {
          description:
            newDescription.trim() === "" ? undefined : newDescription,
        },
      });
    },
    onCancel: () => {
      setDescription(dataset.description ?? "");
    },
  };
}

/**
 * Metadata tab panel inside `DatasetMetaView`: editable description, columns
 * table, and data preview section.
 */
export function DatasetMetadataTabPanel({ data }: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const dataset = data.datasetWithColumnsAndSource;
  const descriptionField = useEditableDescription(data);

  return (
    <Stack gap="xl">
      <Box maw="72ch">
        <EditableDisplayText
          name={t`description`}
          value={descriptionField.description}
          textarea
          onChange={descriptionField.setDescription}
          isSaving={data.isUpdatePending}
          emptyDisplayText={t`No description yet. Add one so teammates know what this dataset covers.`}
          onSave={descriptionField.onSave}
          onCancel={descriptionField.onCancel}
        />
      </Box>
      <AppViewSection
        title={<Trans>Columns</Trans>}
        meta={data.columnsSectionMeta}
      >
        <DatasetMetadataList
          dataset={dataset}
          columnCodesByName={data.columnCodes.byColumnName}
        />
      </AppViewSection>
      <DatasetPreviewSection
        columnNames={data.datasetColumnNames}
        rows={data.previewData}
        maxPreviewRows={GlobalAppConfig.dataManagerApp.maxPreviewRows}
        dateColumnNames={data.dateColumnNames}
        isLoading={data.isLoadingPreviewData}
      />
    </Stack>
  );
}
