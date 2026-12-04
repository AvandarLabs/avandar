import { isDefined } from "@avandar/utils";
import { Box, Stack } from "@mantine/core";
import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import { ManualUploadImportSection } from "@/views/DataManagerApp/DataImportView/ManualUploadView/ManualUploadImportSection";
import { ManualUploadSourceArea } from "@/views/DataManagerApp/DataImportView/ManualUploadView/ManualUploadSourceArea";
import { useFileUrlImport } from "@/views/DataManagerApp/DataImportView/ManualUploadView/useFileUrlImport/useFileUrlImport";
import { useManualUploadParse } from "@/views/DataManagerApp/DataImportView/ManualUploadView/useManualUploadParse/useManualUploadParse";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BoxProps } from "@mantine/core";
import type { ReactNode } from "react";

type Props = BoxProps & {
  /**
   * A file to auto-parse on mount. Used when the import flow is launched
   * by dropping a file onto the app-wide dropzone.
   */
  initialFile?: File;

  /**
   * Called after the dataset save mutation completes successfully.
   * Used by the app-wide import modal to close itself.
   */
  onAfterSave?: () => void;

  /**
   * When set, this callback is invoked with the newly saved dataset instead
   * of the default navigation to the dataset detail page.
   */
  onSaveSuccess?: (dataset: Dataset.T) => void;
};

/**
 * The manual import flow: choose a file or paste a link, then review and
 * name what came out of it.
 */
export function ManualUploadView({
  initialFile,
  onAfterSave,
  onSaveSuccess,
  ...boxProps
}: Readonly<Props>): ReactNode {
  const manualUpload = useManualUploadParse(initialFile);
  const fileUrl = useFileUrlImport(manualUpload.onFileSubmit);
  const { uploadedFile, previewRows, dataSourceMetadata } = manualUpload;
  const hasParsedFile =
    isDefined(previewRows) &&
    isDefined(uploadedFile) &&
    isDefined(dataSourceMetadata);
  const isAcquiring =
    manualUpload.isLoadingFile || fileUrl.phase === "fetching";

  return (
    <Box {...boxProps}>
      <Stack gap="xl">
        <Box {...NuxAnchors.props(NuxAnchors.ids.datasetUploadForm)}>
          <ManualUploadSourceArea
            manualUpload={manualUpload}
            fileUrl={fileUrl}
            uploadedFile={uploadedFile}
            dataSourceMetadata={dataSourceMetadata}
            hasParsedFile={hasParsedFile}
            isAcquiring={isAcquiring}
          />
        </Box>
        {hasParsedFile ? (
          <ManualUploadImportSection
            uploadedFile={uploadedFile}
            previewRows={previewRows}
            dataSourceMetadata={dataSourceMetadata}
            manualUpload={manualUpload}
            onAfterSave={onAfterSave}
            onSaveSuccess={onSaveSuccess}
          />
        ) : null}
      </Stack>
    </Box>
  );
}
