import { useParams } from "@tanstack/react-router";
import { BrokenPageNotice } from "@/views/DataPageView/notices/BrokenPageNotice/BrokenPageNotice";
import { ReloadNotice } from "@/views/DataPageView/notices/ReloadNotice/ReloadNotice";
import { pageReloads } from "@/views/DataPageView/notices/ReloadNotice/pageReloads";
import { DataPageProblem } from "@/views/DataPageView/page/DataPageProblem/DataPageProblem";
import { useCallback, useEffect, useRef, useState } from "react";
import { useCurrentUser } from "@/hooks/users/useCurrentUser";
import { DataPageEditor } from "@/views/DataPageView/page/DataPageEditor";
import { DataPageMessage } from "@/views/DataPageView/page/DataPageMessage";
import { DataPageSkeleton } from "@/views/DataPageView/page/DataPageSkeleton/DataPageSkeleton";
import { useHeldVersions } from "@/views/DataPageView/storage/HeldVersions/useHeldVersions";
import { useLoadedDataPage } from "@/views/DataPageView/storage/useLoadedDataPage/useLoadedDataPage";
import { useGuardUnsavedPage } from "@/views/DataPageView/storage/useGuardUnsavedPage/useGuardUnsavedPage";
import { LeavePageDialog } from "@/views/DataPageView/storage/useGuardUnsavedPage/LeavePageDialog";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataPageEditorGuardControls } from "@/views/DataPageView/page/DataPageEditorSession";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";
import type { SavedHeldVersion } from "@/views/DataPageView/storage/useGuardUnsavedPage/useGuardUnsavedPage";
import type { DataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";
import type { ReactNode } from "react";

/** The workspace page opened by the editor, absent at the development address. */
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
  onOpenCopy?: (dataPageId: DataPage.Id) => void;
  onCopiesSaved?: (copies: SavedHeldVersion[]) => void;
};

/**
 * Opens a page and protects held versions even while its editor reloads.
 * Give it a new key to open another page or to bind another signed-in account.
 */
export function DataPageView({ store, page, onReady, onOpenCopy, onCopiesSaved, startInTitle }: Readonly<Props>): ReactNode {
  const user = useCurrentUser();
  const { workspaceSlug } = useParams({ strict: false });
  const [accountId] = useState(user?.id);
  const isActive = page === undefined || (accountId !== undefined && accountId === user?.id);
  const { loading, attempt, onLoadAgain } = useLoadedDataPage({ store, dataPageId: page?.dataPageId });
  const isReady = isActive && loading.status === "loaded" && loading.result.status === "ready";
  useEffect(() => {
    if (page && isReady) {
      pageReloads.clear(page.dataPageId);
      onReady?.();
    }
  }, [page?.dataPageId, isReady, onReady]);
  const heldVersions = useHeldVersions({ page, onLoadAgain });
  const controls = useRef<DataPageEditorGuardControls | undefined>(undefined);
  const onGuardControls = useCallback((next: DataPageEditorGuardControls | undefined) => {
    controls.current = next;
  }, []);
  const [saving] = useState<DataPageSaving>(() => ({
    get status() { return controls.current?.saving.status ?? "saved"; },
    get revision() { return controls.current?.saving.revision ?? 0; },
    getSnapshot: () => controls.current?.saving.getSnapshot() ?? { status: "saved", revision: 0 },
    saveNow: () => controls.current?.saving.saveNow() ?? Promise.resolve({ status: "saved", revision: 0 }),
    holdSaves: () => controls.current?.saving.holdSaves() ?? (() => {}),
  }));
  const guard = useGuardUnsavedPage({
    saving,
    heldVersions,
    isActive,
    onCopiesSaved,
    holdCurrentVersion: () => controls.current?.holdCurrentVersion(),
  });
  return (
    <>
      {loading.status === "loading" ? <DataPageSkeleton />
        : loading.status === "failed" ? <DataPageMessage><DataPageProblem onRetry={onLoadAgain} /></DataPageMessage>
          : loading.result.status === "invalid" ? <DataPageMessage><BrokenPageNotice name={page?.name} workspaceSlug={page ? workspaceSlug : undefined} /></DataPageMessage>
            : loading.result.document === undefined ? <DataPageMessage><ReloadNotice dataPageId={page?.dataPageId} /></DataPageMessage>
              : (
                <DataPageEditor
                  key={attempt}
                  startInTitle={attempt === 0 && startInTitle}
                  page={page}
                  heldVersions={heldVersions}
                  onOpenCopy={onOpenCopy}
                  onGuardControls={onGuardControls}
                  askToDropHeldVersion={guard.askToDrop}
                  isLeaveDialogActive={guard.isDialogActive}
                  document={loading.result.document}
                  revision={loading.result.revision}
                  store={store}
                  isReadOnly={loading.result.status === "newer"}
                />
              )}
      <LeavePageDialog {...guard.dialogProps} />
    </>
  );
}
