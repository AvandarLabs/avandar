import { useMutation } from "@avandar/query-hooks";
import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, useState } from "react";
import { xlsxImportErrorCopy } from "@/clients/datasets/copy/xlsxImportErrorCopy";
import { LocalDatasetClient } from "@/clients/datasets/LocalDatasetClient/LocalDatasetClient";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { buildDataSourceMetadataFromLoadResult } from "./buildDataSourceMetadataFromLoadResult";
import { loadManualUploadFileResult } from "./loadManualUploadFile";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ManualUploadDataSourceMetadata } from "../../DatasetImportForm/DatasetImportForm.types";
import type {
  FileLoadResult,
  LoadAndParseFileOptions,
  UseLoadManualUploadFileResult,
} from "./useLoadManualUploadFile.types";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";

type Request = {
  datasetId: Dataset.Id;
  type: LoadAndParseFileOptions["type"];
  controller: AbortController;
  /** The server holds, or may hold, this dataset, so never discard it. */
  handedOff: boolean;
  saving?: boolean;
};

function _discard(request: Request | undefined): Promise<void> {
  if (!request || request.handedOff || request.saving) {
    return Promise.resolve();
  }
  request.controller.abort();
  if (request.type !== "xlsx_file") {
    return Promise.resolve();
  }
  return LocalDatasetClient.dropLocalDataset({ datasetId: request.datasetId });
}

type LoaderState = {
  active: { current: Request | undefined };
  setDataSourceMetadata: (
    metadata: ManualUploadDataSourceMetadata | undefined,
  ) => void;
  setPreviewRows: (rows: UnknownRow[] | undefined) => void;
};

type AcceptRequestOptions = {
  state: LoaderState;
  request: Request;
  loadResult: FileLoadResult;
  loadOptions: LoadAndParseFileOptions;
  previewRows: UnknownRow[] | undefined;
};

async function _acceptRequest({
  state,
  request,
  loadResult,
  loadOptions,
  previewRows,
}: AcceptRequestOptions): Promise<void> {
  if (state.active.current === request) {
    state.setDataSourceMetadata(
      buildDataSourceMetadataFromLoadResult({
        loadResult,
        file: loadOptions.file,
        loadAndParseOptions: loadOptions,
      }),
    );
    state.setPreviewRows(previewRows);
  } else {
    await _discard(request);
  }
}

async function _loadWithPreview({
  loadOptions,
  workspaceId,
  userId,
  signal,
}: {
  loadOptions: LoadAndParseFileOptions;
  workspaceId: Workspace.Id;
  userId: User.Id;
  signal: AbortSignal;
}) {
  let previewRows: UnknownRow[] | undefined;
  const loadResult = await loadManualUploadFileResult(loadOptions, {
    workspaceId,
    userId,
    signal,
    onPreviewRows: (rows) => {
      previewRows = rows;
    },
  });
  return { loadResult, previewRows };
}

function _notifyLoadFailure({
  error,
  errorTitle,
  sourceType,
}: {
  error: unknown;
  errorTitle: string;
  sourceType: Request["type"];
}): void {
  if (sourceType === "xlsx_file") {
    Logger.error(error, { devMsg: "Could not read workbook" });
    notifyError(xlsxImportErrorCopy({ error, i18n }));
    return;
  }
  Logger.error(error, { devMsg: "Could not read uploaded file" });
  notifyError({
    title: errorTitle,
    message: i18n._(
      msg`Avandar could not read this file. Check that the file is valid and try uploading it again.`,
    ),
  });
}

type LoadRequestOptions = {
  state: LoaderState;
  loadOptions: LoadAndParseFileOptions;
  workspaceId: Workspace.Id;
  userId: User.Id;
  errorTitle: string;
};

async function _loadRequest(
  options: LoadRequestOptions,
): Promise<FileLoadResult> {
  const { state, loadOptions, workspaceId, userId, errorTitle } = options;
  const previous = state.active.current;
  const request: Request = {
    datasetId: loadOptions.datasetId,
    type: loadOptions.type,
    controller: new AbortController(),
    handedOff: false,
  };
  state.active.current = request;
  try {
    await _discard(previous).catch((error: unknown) => {
      Logger.error(error, { devMsg: "Could not discard previous workbook" });
    });
    request.controller.signal.throwIfAborted();
    const { loadResult, previewRows } = await _loadWithPreview({
      loadOptions,
      workspaceId,
      userId,
      signal: request.controller.signal,
    });
    await _acceptRequest({
      state,
      request,
      loadResult,
      loadOptions,
      previewRows,
    });
    return loadResult;
  } catch (error) {
    if (state.active.current === request) {
      state.setDataSourceMetadata(undefined);
      state.setPreviewRows(undefined);
      _notifyLoadFailure({ error, errorTitle, sourceType: request.type });
    }
    throw error;
  }
}

function useLoadManualUploadMutation(
  state: LoaderState,
): [
  UseLoadManualUploadFileResult["loadFile"],
  UseLoadManualUploadFileResult["isLoadingFile"],
] {
  const { t } = useLingui();
  const user = useCurrentUser();
  const workspace = useCurrentWorkspace();
  const [loadFile, isLoadingFile] = useMutation({
    mutationFn: (loadOptions: LoadAndParseFileOptions) => {
      return _loadRequest({
        state,
        loadOptions,
        workspaceId: workspace.id,
        userId: user!.id as User.Id,
        errorTitle: t`Could not read file`,
      });
    },
    onError: () => {},
  });
  return [loadFile, isLoadingFile] as const;
}

function useDiscardOnUnmount(active: LoaderState["active"]): void {
  const mounted = useRef(false);
  useEffect(
    function discardActiveUploadOnUnmount() {
      mounted.current = true;
      return () => {
        mounted.current = false;
        // StrictMode repeats mount effects. Defer cleanup by a microtask.
        queueMicrotask(() => {
          if (!mounted.current) {
            const request = active.current;
            active.current = undefined;
            void _discard(request).catch(() => {});
          }
        });
      };
    },
    [active],
  );
}

/** Loads preview rows and metadata from the current upload request only. */
export function useLoadManualUploadFile(): UseLoadManualUploadFileResult {
  const [dataSourceMetadata, setDataSourceMetadata] =
    useState<ManualUploadDataSourceMetadata>();
  const [previewRows, setPreviewRows] = useState<UnknownRow[]>();
  const active = useRef<Request | undefined>(undefined);
  const [loadFile, isLoadingFile] = useLoadManualUploadMutation({
    active,
    setDataSourceMetadata,
    setPreviewRows,
  });
  useDiscardOnUnmount(active);
  return {
    loadFile,
    isLoadingFile,
    previewRows,
    dataSourceMetadata,
    setDataSourceMetadata,
    protectSave: (datasetId) => {
      const request = active.current;
      if (!request || request.datasetId !== datasetId || request.saving) {
        return undefined;
      }
      request.saving = true;
      return (outcome) => {
        request.saving = false;
        // Never cleared: a retry reuses this dataset id, so a later refusal
        // does not show that an earlier attempt wrote nothing.
        request.handedOff ||= outcome !== "rejected";
        if (active.current !== request) {
          void _discard(request).catch(() => {});
        }
      };
    },
    markSaved: (datasetId) => {
      if (active.current?.datasetId === datasetId) {
        active.current.handedOff = true;
      }
    },
    clearLoadedFile: () => {
      const request = active.current;
      active.current = undefined;
      setDataSourceMetadata(undefined);
      setPreviewRows(undefined);
      void _discard(request).catch(() => {});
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
