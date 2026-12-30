import { Trans } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { DatasetPreviewBlock } from "@/components/DatasetPreviewBlock/DatasetPreviewBlock";
import { AppViewSection } from "@/components/layouts/AppView/AppViewSection/AppViewSection";
import { PdfAwaitingSelectionSection } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportFeedback/PdfAwaitingSelectionSection";
import { DatasetParseControls } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetParseControls";
import { DatasetParseOptionsBar } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetParseOptionsBar/DatasetParseOptionsBar";
import { isPdfAwaitingSelection } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/isPdfAwaitingSelection";
import type { DatasetImportFeedbackProps } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportFeedback/DatasetImportFeedback";
import type { DataSourceMetadata } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { UnknownObject } from "@avandar/utils";
import type { ReactNode } from "react";

type Props = {
  columns: DatasetImportFeedbackProps["columns"];
  columnsMeta: string;
  dataSourceMetadata: DataSourceMetadata;
  isProcessing: boolean;
  onDataSourceMetadataChange: DatasetImportFeedbackProps["onDataSourceMetadataChange"];
  onRequestDataReparse: DatasetImportFeedbackProps["onRequestDataReparse"];
  previewMeta: string;
  previewRows: UnknownObject[];
  sourceFile?: File;
};

/** The sampled rows and columns, with the controls to parse them again. */
export function DatasetPreview(props: Readonly<Props>): ReactNode {
  const { dataSourceMetadata } = props;
  const isPdfSource = dataSourceMetadata.sourceType === "pdf_file";

  if (isPdfAwaitingSelection(dataSourceMetadata)) {
    return <PdfAwaitingSelectionSection {...props} />;
  }

  return (
    <Stack gap="xl">
      {/*
        A PDF is parameterised by regions drawn on the rendered page, so its
        controls need a section of their own rather than a strip above the
        grid. Every other source type fits on one line.
      */}
      {isPdfSource ? (
        <AppViewSection title={<Trans>What to read</Trans>}>
          <DatasetParseControls
            onDataSourceMetadataChange={props.onDataSourceMetadataChange}
            onRequestDataReparse={props.onRequestDataReparse}
            sourceFile={props.sourceFile}
            {...dataSourceMetadata}
          />
        </AppViewSection>
      ) : null}

      <DatasetPreviewBlock
        isXlsxPreview={dataSourceMetadata.sourceType === "xlsx_file"}
        previewRows={props.previewRows}
        columns={props.columns}
        previewMeta={props.previewMeta}
        columnsMeta={props.columnsMeta}
        previewControls={
          isPdfSource ? null : (
            <DatasetParseOptionsBar
              dataSourceMetadata={dataSourceMetadata}
              isProcessing={props.isProcessing}
              onDataSourceMetadataChange={props.onDataSourceMetadataChange}
              onRequestDataReparse={props.onRequestDataReparse}
            />
          )
        }
      />
    </Stack>
  );
}
