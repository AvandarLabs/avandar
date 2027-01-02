import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isDesktop } from "$/platform/isDesktop";
import { createDraftPictureSource } from "@/clients/dataPages/pictures/DataPagePictureSource";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { pageReloads } from "@/views/DataPageView/notices/ReloadNotice/pageReloads";
import { isPhone } from "@/views/DataPageView/page/PageView/isPhone";
import { DataPagePictureSourceContext } from "@/views/DataPageView/pictures/DataPagePictureSourceContext";
import { useHeldVersions } from "@/views/DataPageView/storage/HeldVersions/useHeldVersions";
import { LeavePageDialog } from "@/views/DataPageView/storage/useGuardUnsavedPage/LeavePageDialog";
import { useGuardUnsavedPage } from "@/views/DataPageView/storage/useGuardUnsavedPage/useGuardUnsavedPage";
import { useLoadedDataPage } from "@/views/DataPageView/storage/useLoadedDataPage/useLoadedDataPage";
import { DataPageEditorContent } from "./DataPageEditorContent";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CopiedDataPage } from "@/clients/dataPages/drafts/copyDataPage/copyDataPage";
import type { DataPageEditorGuardControls } from "@/views/DataPageView/page/DataPageEditorSession";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";
import type { DataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";
import type { SavedHeldVersion } from "@/views/DataPageView/storage/useGuardUnsavedPage/useGuardUnsavedPage";
import type { ReactNode, RefObject } from "react";

/**
 * The workspace page opened by the editor, absent at the development address.
 */
export type DataPageIdentity = {
  dataPageId: DataPage.Id;
  workspaceId: Workspace.Id;
  name: string;
};

type Props = {
  store: DataPageStore;
  startInTitle?: boolean;
  page?: DataPageIdentity;
  onReady?: () => void;
  onOpenCopy?: (copy: CopiedDataPage) => void;
  onCopiesSaved?: (copies: SavedHeldVersion[]) => void;
};

function useEditorSavingBridge(
  controls: RefObject<DataPageEditorGuardControls | undefined>,
): DataPageSaving {
  const [saving] = useState<DataPageSaving>(() => {
    return {
      get status() {
        return controls.current?.saving.status ?? "saved";
      },
      get revision() {
        return controls.current?.saving.revision ?? 0;
      },
      getSnapshot: () => {
        return (
          controls.current?.saving.getSnapshot() ?? {
            status: "saved",
            revision: 0,
          }
        );
      },
      saveNow: () => {
        return (
          controls.current?.saving.saveNow() ??
          Promise.resolve({ status: "saved", revision: 0 })
        );
      },
      holdSaves: () => {
        return controls.current?.saving.holdSaves() ?? (() => {});
      },
    };
  });
  return saving;
}

function _makePictureBridge(
  controls: RefObject<DataPageEditorGuardControls | undefined>,
): Pick<
  DataPageEditorGuardControls["pictures"],
  "getWorkingCount" | "subscribe" | "waitUntilIdle"
> {
  return {
    getWorkingCount: () => {
      return controls.current?.pictures.getWorkingCount() ?? 0;
    },
    subscribe: (listener) => {
      return controls.current?.pictures.subscribe(listener) ?? (() => {});
    },
    waitUntilIdle: () => {
      return controls.current?.pictures.waitUntilIdle() ?? Promise.resolve();
    },
  };
}

function usePageEditorGuard(
  options: Readonly<{
    heldVersions: ReturnType<typeof useHeldVersions>;
    isActive: boolean;
    guardSignOut: boolean;
    onCopiesSaved: Props["onCopiesSaved"];
  }>,
): {
  guard: ReturnType<typeof useGuardUnsavedPage>;
  onGuardControls: (controls: DataPageEditorGuardControls | undefined) => void;
} {
  const { heldVersions, isActive, guardSignOut, onCopiesSaved } = options;
  const controls = useRef<DataPageEditorGuardControls | undefined>(undefined);
  const onGuardControls = useCallback(
    (nextControls: DataPageEditorGuardControls | undefined) => {
      controls.current = nextControls;
    },
    [],
  );
  const saving = useEditorSavingBridge(controls);
  const guard = useGuardUnsavedPage({
    saving,
    pictures: _makePictureBridge(controls),
    heldVersions,
    isActive,
    guardSignOut,
    onCopiesSaved,
    lockPage: () => {
      return controls.current?.lockPage() ?? (() => {});
    },
    holdCurrentVersion: () => {
      return controls.current?.holdCurrentVersion();
    },
  });
  return { guard, onGuardControls };
}

function useEditorPage(
  options: Readonly<
    Pick<Props, "store" | "page" | "onReady"> & {
      accountId: User.Id | undefined;
    }
  >,
): ReturnType<typeof useLoadedDataPage> & { isActive: boolean } {
  const { store, page, onReady } = options;
  const user = useCurrentUser();
  const accountId = options.accountId;
  const isActive =
    page === undefined || (accountId !== undefined && accountId === user?.id);
  const { loading, attempt, onLoadAgain } = useLoadedDataPage({
    store,
    dataPageId: page?.dataPageId,
  });
  const dataPageId = page?.dataPageId;
  const isReady =
    isActive &&
    loading.status === "loaded" &&
    loading.result.status === "ready";
  useEffect(
    function announceReadyDraft() {
      if (dataPageId !== undefined && isReady) {
        pageReloads.clear(dataPageId);
        onReady?.();
      }
    },
    [dataPageId, isReady, onReady],
  );
  return { loading, attempt, onLoadAgain, isActive };
}

function useDraftPictureSource(
  options: Readonly<{
    dataPageId: DataPage.Id | undefined;
    accountId: User.Id | undefined;
  }>,
): ReturnType<typeof createDraftPictureSource> | undefined {
  const { dataPageId, accountId } = options;
  return useMemo(() => {
    return dataPageId !== undefined && accountId && !isDesktop()
      ? createDraftPictureSource({
          dataPageId,
          expectedAccountId: accountId,
        })
      : undefined;
  }, [dataPageId, accountId]);
}

/**
 * Opens a page and protects held versions even while its editor reloads.
 * Give it a new key to open another page or to bind another signed-in account.
 */
export function DataPageView(props: Readonly<Props>): ReactNode {
  const { store, page, onReady, onOpenCopy, onCopiesSaved, startInTitle } =
    props;
  const user = useCurrentUser();
  const [accountId] = useState(user?.id);
  const [isPhoneReader] = useState(isPhone);
  const dataPageId = page?.dataPageId;
  const source = useDraftPictureSource({ dataPageId, accountId });
  const { loading, attempt, onLoadAgain, isActive } = useEditorPage({
    accountId,
    store,
    page,
    onReady,
  });
  const heldVersions = useHeldVersions({ page, onLoadAgain });
  const { guard, onGuardControls } = usePageEditorGuard({
    heldVersions,
    isActive: isActive && !isPhoneReader,
    guardSignOut: page !== undefined,
    onCopiesSaved,
  });
  return (
    <>
      <DataPagePictureSourceContext.Provider value={source}>
        <DataPageEditorContent
          loading={loading}
          attempt={attempt}
          onLoadAgain={onLoadAgain}
          page={page}
          isPhoneReader={isPhoneReader}
          editorProps={{
            store,
            expectedAccountId: accountId,
            startInTitle,
            heldVersions,
            onOpenCopy,
            onGuardControls,
            askToDropHeldVersion: guard.askToDrop,
            isLeaveDialogActive: guard.isDialogActive,
          }}
        />
      </DataPagePictureSourceContext.Provider>
      <LeavePageDialog {...guard.dialogProps} />
    </>
  );
}
