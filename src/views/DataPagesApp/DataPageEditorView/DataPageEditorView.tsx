import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { useUserAppRoles } from "@/hooks/permissions/useUserAppRoles/useUserAppRoles";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import { getVersionFromAvaPageData } from "@/views/DataPagesApp/AvaPage/migrations/getVersionFromAvaPageData";
import { getAvaPageMetadataFromDataPage } from "@/views/DataPagesApp/AvaPage/utils/getAvaPageMetadataFromDataPage/getAvaPageMetadataFromDataPage";
import { upgradeAvaPageData } from "@/views/DataPagesApp/AvaPage/utils/upgradeAvaPageData";
import { DataPageEditorStateManager } from "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager";
import { DataPageEditorContent } from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorContent";
import { enqueueDataPageSave } from "@/views/DataPagesApp/DataPageEditorView/dataPageSaveHelpers";
import { useDataPagePuckConfig } from "@/views/DataPagesApp/DataPageEditorView/useDataPagePuckConfig/useDataPagePuckConfig";
import "@puckeditor/core/puck.css";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaPageData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";
import type {
  DataPageUpdateMutationResult,
  PendingSaveSnapshot,
} from "@/views/DataPagesApp/DataPageEditorView/dataPageSaveHelpers";
import type { ReactElement } from "react";

type Props = {
  dataPage: DataPage.T;
  workspaceSlug: string;
};

function _getInitialEditorData(
  options: Readonly<{ dataPage: DataPage.T; untitledDataPage: string }>,
): AvaPageData {
  const dataPageConfigData = options.dataPage.config as AvaPageData;
  return upgradeAvaPageData({
    ...dataPageConfigData,
    root: {
      ...dataPageConfigData.root,
      props: {
        ...dataPageConfigData.root.props,
        title: options.dataPage.name || options.untitledDataPage,
        schemaVersion: getVersionFromAvaPageData(dataPageConfigData),
      },
    },
  });
}

function useRegisterActiveDataPage(
  options: Readonly<{
    dataPageId: DataPage.Id;
    initialEditorData: AvaPageData;
    dispatch: ReturnType<typeof DataPageEditorStateManager.useDispatch>;
  }>,
): void {
  const { dataPageId, initialEditorData, dispatch } = options;
  const initialEditorDataRef = useRef(initialEditorData);
  useEffect(
    function trackInitialEditorData() {
      initialEditorDataRef.current = initialEditorData;
    },
    [initialEditorData],
  );
  useEffect(
    function registerActiveDataPage() {
      // Seed from a ref so a loader refetch with a new data page object does
      // not remount Puck. Unsaved edits live in editorData; bumping
      // editorRevision would reload the canvas table.
      dispatch.setActiveDataPage({
        dataPageId,
        editorData: initialEditorDataRef.current,
      });
      return () => {
        return dispatch.setActiveDataPage(undefined);
      };
    },
    [dataPageId, dispatch],
  );
}

type UseDataPageSaveMutationOptions = {
  dataPage: DataPage.T;
  savedMessage: string;
  pendingSavesRef: React.RefObject<WeakMap<object, PendingSaveSnapshot>>;
  appliedSaveSequenceRef: React.RefObject<number>;
  onDataPageSaved: (dataPage: DataPage.T) => void;
  dispatch: ReturnType<typeof DataPageEditorStateManager.useDispatch>;
};

/**
 * The data page update, which marks the editor saved and refreshes its
 * queries.
 */
function useDataPageSaveMutation({
  dataPage,
  savedMessage,
  dispatch,
  pendingSavesRef,
  appliedSaveSequenceRef,
  onDataPageSaved,
}: UseDataPageSaveMutationOptions): DataPageUpdateMutationResult {
  const activeDataPageIdRef = useRef(dataPage.id);
  activeDataPageIdRef.current = dataPage.id;
  return DataPageClient.useUpdate({
    queriesToInvalidate: [
      DataPageClient.QueryKeys.getAll(),
      DataPageClient.QueryKeys.getById({ id: dataPage.id }),
    ],
    onSuccess: (updatedDataPage, variables) => {
      if (
        variables.id !== activeDataPageIdRef.current ||
        updatedDataPage.id !== activeDataPageIdRef.current
      ) {
        return;
      }
      const pending = pendingSavesRef.current.get(variables);
      if (
        pending === undefined ||
        pending.sequence > appliedSaveSequenceRef.current
      ) {
        appliedSaveSequenceRef.current =
          pending?.sequence ?? appliedSaveSequenceRef.current;
        onDataPageSaved(updatedDataPage);
      }
      notifySuccess(savedMessage);
      dispatch.markSaved(pending?.editorData);
    },
  });
}

type UseSaveDataPageOptions = {
  dataPage: DataPage.T;
  dataPageTitle: string;
  editorData: AvaPageData | undefined;
  onDataPageSaved: (dataPage: DataPage.T) => void;
  savedMessage: string;
  dispatch: ReturnType<typeof DataPageEditorStateManager.useDispatch>;
};

function useNotifySaveFailure(): (error: unknown) => void {
  const { t } = useLingui();
  return useCallback(
    (error: unknown) => {
      notifyError(
        t`Failed to save dashboard: ${error instanceof Error ? error.message : String(error)}`,
      );
    },
    [t],
  );
}

function useSaveDataPage(
  options: Readonly<UseSaveDataPageOptions>,
): (savedData: AvaPageData) => void {
  const queryClient = useQueryClient();
  const notifySaveFailure = useNotifySaveFailure();
  const { dataPage, dataPageTitle, editorData } = options;
  const { id: dataPageId, workspaceId } = dataPage;
  const pendingSavesRef = useRef(new WeakMap<object, PendingSaveSnapshot>());
  const appliedSaveSequenceRef = useRef(0);
  const [saveDataPage] = useDataPageSaveMutation({
    dataPage,
    savedMessage: options.savedMessage,
    dispatch: options.dispatch,
    pendingSavesRef,
    appliedSaveSequenceRef,
    onDataPageSaved: options.onDataPageSaved,
  });
  // Depends on the primitives, not on `options`: the caller builds that object
  // inline, so a new identity arrives on every render and the callback would
  // memoize nothing.
  return useCallback(
    (savedData: AvaPageData): void => {
      enqueueDataPageSave({
        savedData,
        dataPageId,
        dataPageTitle,
        workspaceId,
        queryClient,
        pendingSavesRef,
        editorSnapshot: editorData,
        saveDataPage,
        notifySaveFailure,
      });
    },
    [
      dataPageId,
      dataPageTitle,
      saveDataPage,
      workspaceId,
      queryClient,
      notifySaveFailure,
      editorData,
    ],
  );
}

/** Public type for data page editor view state. */
export type DataPageEditorViewState = {
  dataPageTitle: string;
  editorData: AvaPageData | undefined;
  editorRevision: number;
  hasUnsavedChanges: boolean;
  initialEditorData: AvaPageData;
  isShareOnlyAccess: boolean;
  metadata: ReturnType<typeof getAvaPageMetadataFromDataPage>;
  onSave: (savedData: AvaPageData) => void;
  puckConfig: ReturnType<typeof useDataPagePuckConfig>;
  dispatch: ReturnType<typeof DataPageEditorStateManager.useDispatch>;
};

function useInitialEditorData(
  options: Readonly<{
    dataPage: DataPage.T;
    dataPageTitle: string;
  }>,
): AvaPageData {
  return useMemo(() => {
    return _getInitialEditorData({
      dataPage: options.dataPage,
      untitledDataPage: options.dataPageTitle,
    });
  }, [options.dataPage, options.dataPageTitle]);
}

function useDataPageEditorMetadata(
  dataPage: Readonly<DataPage.T>,
): ReturnType<typeof getAvaPageMetadataFromDataPage> {
  return useMemo(() => {
    return getAvaPageMetadataFromDataPage({ dataPage, surface: "editor" });
  }, [dataPage]);
}

function useDataPageEditorViewState(
  options: Readonly<{
    dataPage: DataPage.T;
    onDataPageSaved: (dataPage: DataPage.T) => void;
  }>,
): DataPageEditorViewState {
  const { dataPage, onDataPageSaved } = options;
  const { t, i18n } = useLingui();
  const [appRoles] = useUserAppRoles();
  const dispatch = DataPageEditorStateManager.useDispatch();
  const editorState = DataPageEditorStateManager.useState();
  const dataPageTitle = dataPage.name ?? t`Untitled dashboard`;
  const initialEditorData = useInitialEditorData({ dataPage, dataPageTitle });
  useRegisterActiveDataPage({
    dataPageId: dataPage.id,
    initialEditorData,
    dispatch,
  });
  const puckConfig = useDataPagePuckConfig({
    dataPageTitle,
    workspaceId: dataPage.workspaceId,
    dataPageId: dataPage.id,
    i18n,
  });
  const onSave = useSaveDataPage({
    dataPage,
    dataPageTitle,
    editorData: editorState.editorData,
    onDataPageSaved,
    savedMessage: t`Dashboard saved successfully!`,
    dispatch,
  });
  return {
    dataPageTitle,
    ...editorState,
    initialEditorData,
    isShareOnlyAccess: !!appRoles && !appRoles.data_pages,
    metadata: useDataPageEditorMetadata(dataPage),
    onSave,
    puckConfig,
    dispatch,
  };
}

/** Renders the data page editor and its persistence toolbar. */
export function DataPageEditorView({
  dataPage,
  workspaceSlug,
}: Readonly<Props>): ReactElement {
  const [savedDataPage, setSavedDataPage] = useState<{
    loaded: DataPage.T;
    updated: DataPage.T;
  }>();
  const currentDataPage =
    savedDataPage?.loaded === dataPage ? savedDataPage.updated : dataPage;
  const onDataPageSaved = useCallback(
    (updated: DataPage.T) => {
      setSavedDataPage({ loaded: dataPage, updated });
    },
    [dataPage],
  );
  const state = useDataPageEditorViewState({
    dataPage: currentDataPage,
    onDataPageSaved,
  });
  return (
    <DataPageEditorContent
      dataPage={currentDataPage}
      state={state}
      workspaceSlug={workspaceSlug}
    />
  );
}
