import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { DatasetParseControls } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetParseControls";
import type { DatasetImportFeedbackProps } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportFeedback/DatasetImportFeedback";
import type { DataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { ReactNode } from "react";

type Props = {
  dataSourceMetadata: DataSourceMetadata;
  onDataSourceMetadataChange: DatasetImportFeedbackProps["onDataSourceMetadataChange"];
  onRequestDataReparse: DatasetImportFeedbackProps["onRequestDataReparse"];
  sourceFile?: File;
};

/**
 * Prompts the user to mark a region on a newly uploaded PDF instead of
 * rendering a misleading empty preview grid.
 */
export function PdfAwaitingSelectionSection({
  dataSourceMetadata,
  onDataSourceMetadataChange,
  onRequestDataReparse,
  sourceFile,
}: Readonly<Props>): ReactNode {
  return (
    <AppViewSection title={<Trans>Choose what to read</Trans>}>
      <Stack gap="md">
        <Text size="sm" c="dimmed" maw="65ch">
          <Trans>
            Draw a box around a table, chart, or block of text on the page, or
            highlight a sentence. Avandar reads only what you mark.
          </Trans>
        </Text>
        {/*
          The picker has to be reachable in this state: it is the only way to
          end it, and a region change re-extracts on its own.
        */}
        <DatasetParseControls
          onDataSourceMetadataChange={onDataSourceMetadataChange}
          onRequestDataReparse={onRequestDataReparse}
          sourceFile={sourceFile}
          {...dataSourceMetadata}
        />
      </Stack>
    </AppViewSection>
  );
}
