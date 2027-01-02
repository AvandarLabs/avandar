import { EditableDisplayText } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Box, Stack } from "@mantine/core";
import { GlobalAppConfig } from "$/config/GlobalAppConfig";
import { DatasetPreviewSection } from "@/components/DatasetPreviewSection/DatasetPreviewSection";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { DatasetLocationsSection } from "@/views/DataManagerApp/DatasetMetaView/DatasetLocationsSection/DatasetLocationsSection";
import { DatasetMetadataList } from "@/views/DataManagerApp/DatasetMetaView/DatasetMetadataList";
import type { DatasetMetaData } from "@/views/DataManagerApp/DatasetMetaView/useDatasetMetaData";
import type { ReactNode } from "react";

/** Draft state and persistence callbacks for the dataset description field. */
export type EditableDescriptionState = {
  description: string;
  onChange: (nextDescription: string) => void;
  onSave: (newDescription: string, previousDescription: string) => void;
};

type Props = {
  data: DatasetMetaData;
  descriptionField: EditableDescriptionState;
};

/**
 * Metadata tab panel inside `DatasetMetaView`: editable description, columns
 * table, the Locations section for a located dataset, and data preview
 * section.
 */
export function DatasetMetadataTabPanel({
  data,
  descriptionField,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const dataset = data.datasetWithColumnsAndSource;

  return (
    <Stack gap="xl">
      <Box maw="72ch">
        <EditableDisplayText
          name={t`description`}
          value={descriptionField.description}
          textarea
          onChange={descriptionField.onChange}
          isSaving={data.isUpdatePending}
          emptyDisplayText={t`No description yet. Add one so teammates know what this dataset covers.`}
          onSave={descriptionField.onSave}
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
      {dataset.sourceType === "virtual" ? null : (
        <DatasetLocationsSection datasetId={dataset.id} />
      )}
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
