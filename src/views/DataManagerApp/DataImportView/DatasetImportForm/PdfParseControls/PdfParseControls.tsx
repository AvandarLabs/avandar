import { Stack } from "@mantine/core";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { PdfOutputModeControl } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/PdfParseControls/PdfOutputModeControl";
import { usePdfParseControls } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/PdfParseControls/usePdfParseControls";
import { PdfRegionPicker } from "@/views/DataManagerApp/DataImportView/ManualUploadView/PdfTablePicker/PdfRegionPicker/PdfRegionPicker";
import { PdfReviewGrid } from "@/views/DataManagerApp/DataImportView/ManualUploadView/PdfTablePicker/PdfReviewGrid/PdfReviewGrid";
import type {
  DataSourceMetadata,
  PdfDataSourceMetadata,
} from "@/views/DataManagerApp/DataImportView/DatasetImportForm/DatasetImportForm.types";
import type { FileParseOptions } from "@/views/DataManagerApp/DataImportView/DatasetImportForm/useSaveDataset/useSaveDataset";
import type { ReactNode } from "react";

type Props = {
  /** The uploaded PDF, needed to render the page the user draws on. */
  sourceFile: File;
  metadata: PdfDataSourceMetadata;
  onDataSourceMetadataChange: (options: DataSourceMetadata) => void;
  onRequestDataReparse: (parseOptions: FileParseOptions) => void;
};

/**
 * What a PDF import is parameterised by: which parts of the page to read,
 * and what the user makes of what was read there.
 *
 * Changing a region goes back through the normal re-parse path, while review
 * corrections and model-assisted rows write straight back into
 * `datasetLoadResult` so saved rows always match what the user approved.
 */
export function PdfParseControls(props: Readonly<Props>): ReactNode {
  const { sourceFile, metadata } = props;
  const workspace = useCurrentWorkspace();
  const user = useCurrentUser();
  const loadResult = metadata.datasetLoadResult;
  const controls = usePdfParseControls(props);

  return (
    <Stack gap="md" w="100%">
      <PdfOutputModeControl
        copy={controls.copy}
        mode={controls.resolution.mode}
        isKeepAvailable={controls.resolution.isKeepAvailable}
        onModeChange={controls.onOutputModeChange}
      />
      <PdfRegionPicker
        file={sourceFile}
        pageCount={loadResult.pageCount}
        pages={loadResult.pages}
        regions={controls.regions}
        tables={loadResult.tables}
        classifications={loadResult.classifications}
        activeRegionId={controls.activeRegionId}
        focusedProvenance={controls.focusedProvenance}
        workspaceId={workspace.id}
        userId={user?.id}
        onRegionsChange={controls.onRegionsChange}
        onActiveRegionChange={controls.setActiveRegionId}
        onAssistApplied={({ table, llmModel }) => {
          controls.applyReviewedTable(table, { llmModel });
        }}
      />
      {controls.activeTable ? (
        <PdfReviewGrid
          table={controls.activeTable}
          onTableChange={controls.applyReviewedTable}
          onRowFocus={controls.setFocusedProvenance}
        />
      ) : null}
    </Stack>
  );
}
