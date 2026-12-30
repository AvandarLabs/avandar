import { useCallback, useRef, useState } from "react";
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
  page?: DataPageIdentity;
  onOpenCopy?: (dataPageId: DataPage.Id) => void | Promise<void>;
  onCopiesSaved?: (copies: SavedHeldVersion[]) => void;
};

/**
 * Opens a page and protects held versions even while its editor reloads.
 * Give it a new key to open another page or to bind another signed-in account.
 */
export function DataPageView({ store, page, onOpenCopy, onCopiesSaved }: Readonly<Props>): ReactNode {
  const user = useCurrentUser();
  const [accountId] = useState(user?.id);
  const isActive = page === undefined || (accountId !== undefined && accountId === user?.id);
  const { loading, attempt, onLoadAgain } = useLoadedDataPage({ store, dataPageId: page?.dataPageId });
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
    canCopy: page !== undefined,
    isActive,
    onCopiesSaved,
    holdCurrentVersion: () => controls.current?.holdCurrentVersion(),
  });
  return (
    <>
      {loading.status === "loading" ? <DataPageSkeleton />
        : loading.status === "failed" ? <DataPageMessage reason="failed" onRetry={onLoadAgain} />
          : loading.result.status === "invalid" ? <DataPageMessage reason="invalid" />
            : loading.result.document === undefined ? <DataPageMessage reason="newer" />
              : (
                <DataPageEditor
                  key={attempt}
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
