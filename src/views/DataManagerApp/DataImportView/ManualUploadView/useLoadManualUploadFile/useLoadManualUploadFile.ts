import { useMutation } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { notifyError } from "@/utils/notifications/notify";
import { buildDataSourceMetadataFromLoadResult } from "./buildDataSourceMetadataFromLoadResult";
import { loadManualUploadFileResult } from "./loadManualUploadFile";
import type { User } from "$/models/User/User";
import type { ManualUploadDataSourceMetadata } from "../../DatasetImportForm/DatasetImportForm.types";
import type {
  LoadAndParseFileOptions,
  UseLoadManualUploadFileResult,
} from "./useLoadManualUploadFile.types";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";

function useLoadManualUploadMutation(options: {
  pendingPreviewRowsRef: { value: UnknownRow[] | undefined };
  setDataSourceMetadata: (
    metadata: ManualUploadDataSourceMetadata | undefined,
  ) => void;
  setPreviewRows: (rows: UnknownRow[] | undefined) => void;
}): readonly [
  UseLoadManualUploadFileResult["loadFile"],
  UseLoadManualUploadFileResult["isLoadingFile"],
] {
  const { t } = useLingui();
  const user = useCurrentUser();
  const workspace = useCurrentWorkspace();
  const [loadFile, isLoadingFile] = useMutation({
    mutationFn: (loadOptions: LoadAndParseFileOptions) => {
      return loadManualUploadFileResult(loadOptions, {
        workspaceId: workspace.id,
        userId: user!.id as User.Id,
        onPreviewRows: (rows) => {
          options.pendingPreviewRowsRef.value = rows;
        },
      });
    },
    onSuccess: (loadResult, inputParams) => {
      options.setDataSourceMetadata(
        buildDataSourceMetadataFromLoadResult({
          loadResult,
          file: inputParams.file,
          loadAndParseOptions: inputParams,
        }),
      );
      options.setPreviewRows(options.pendingPreviewRowsRef.value);
      options.pendingPreviewRowsRef.value = undefined;
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : String(err);
      notifyError({ title: t`Could not read file`, message });
    },
  });
  return [loadFile, isLoadingFile] as const;
}

/**
 * Loads a manually uploaded file into local storage and DuckDB in two phases:
 * a fast sniff awaited by this hook, and background parquet transcoding.
 * Does not save the dataset to the backend database (that is `useSaveDataset`).
 */
export function useLoadManualUploadFile(): UseLoadManualUploadFileResult {
  const [dataSourceMetadata, setDataSourceMetadata] =
    useState<ManualUploadDataSourceMetadata>();
  const [previewRows, setPreviewRows] = useState<UnknownRow[]>();
  const pendingPreviewRowsRef = useState<{ value: UnknownRow[] | undefined }>(
    () => {
      return { value: undefined };
    },
  )[0];
  const [loadFile, isLoadingFile] = useLoadManualUploadMutation({
    pendingPreviewRowsRef,
    setDataSourceMetadata,
    setPreviewRows,
  });

  return {
    loadFile,
    isLoadingFile,
    previewRows,
    dataSourceMetadata,
    setDataSourceMetadata,
    clearLoadedFile: () => {
      setDataSourceMetadata(undefined);
      setPreviewRows(undefined);
      pendingPreviewRowsRef.value = undefined;
    },
  };
}

export type {
  CsvFileLoadResult,
  FileLoadResult,
  LoadAndParseFileOptions,
  ParseManualFileOptions,
  PdfFileLoadResult,
  XlsxFileLoadResult,
} from "./useLoadManualUploadFile.types";
