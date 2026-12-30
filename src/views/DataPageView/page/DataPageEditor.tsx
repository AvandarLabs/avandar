import { useLingui } from "@lingui/react/macro";
import { useLayoutEffect, useMemo, useRef } from "react";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PageBar } from "@/views/DataPageView/page/PageBar/PageBar";
import { PageNotice } from "@/views/DataPageView/page/PageNotice/PageNotice";
import { PageSheet } from "@/views/DataPageView/page/PageSheet/PageSheet";
import { useDataPageEditor } from "@/views/DataPageView/page/useDataPageEditor";
import { useDataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";
import type { ReactNode } from "react";

import { DataPageEditorAdapter } from "@/views/DataPageView/document/DataPageEditorAdapter/DataPageEditorAdapter";
import { AddLine } from "@/views/DataPageView/editor/SlashMenu/AddLine/AddLine";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageIdentity } from "@/views/DataPageView/DataPageView";
import type { HeldVersions } from "@/views/DataPageView/storage/HeldVersions/useHeldVersions";

import type { DataPageEditorGuardControls } from "@/views/DataPageView/page/DataPageEditorSession";

type Props = {
  startInTitle?: boolean;
  onGuardControls: (controls: DataPageEditorGuardControls | undefined) => void;
  askToDropHeldVersion: (id: string) => void;
  isLeaveDialogActive: boolean;
  page: DataPageIdentity | undefined;
  heldVersions: HeldVersions;
  onOpenCopy?: (dataPageId: DataPage.Id) => void | Promise<void>;
  document: DataPageDocument.T;

  /** The revision `document` was loaded at. */
  revision: number;
  store: DataPageStore;

  /** Shows the page without a way to change or save it. */
  isReadOnly?: boolean;
};

/** An open page: its bar, its title and its blocks, all editable. */
export function DataPageEditor({
  document: pageDocument,
  store,
  revision,
  isReadOnly = false,
  startInTitle = false,
  page,
  heldVersions,
  onOpenCopy,
  onGuardControls,
  askToDropHeldVersion,
  isLeaveDialogActive,
}: Props): ReactNode {
  const { t } = useLingui();
  const { editor, widgetHosts } = useDataPageEditor({
    document: pageDocument,
    ariaLabel: t`Page content`,
    isReadOnly,
    onEnterTitle: () => {
      document.querySelector<HTMLElement>("[data-page-title]")?.focus();
    },
  });
  const saving = useDataPageSaving({ editor, store, revision, isReadOnly });
  const heldCurrentVersion = useRef(false);
  const holdCurrentVersion = () => {
    if (!heldCurrentVersion.current) {
      heldCurrentVersion.current = true;
      heldVersions.hold(DataPageEditorAdapter.fromEditor(AddLine.getCleanDoc(editor.view).toJSON()));
    }
  };
  useLayoutEffect(() => {
    if (saving.status === "stale") {
      holdCurrentVersion();
    }
  }, [saving.status, holdCurrentVersion]);
  useLayoutEffect(() => {
    onGuardControls({ saving, holdCurrentVersion });
    return () => onGuardControls(undefined);
  }, [onGuardControls, saving, holdCurrentVersion]);
  const session = useMemo(() => {
    return { startInTitle, editor, widgetHosts, saving, isReadOnly: isReadOnly || saving.status === "stale", page, heldVersions, onOpenCopy, askToDropHeldVersion, isLeaveDialogActive };
  }, [startInTitle, editor, widgetHosts, saving, isReadOnly, page, heldVersions, onOpenCopy, askToDropHeldVersion, isLeaveDialogActive]);
  return (
    <DataPageEditorSessionContext.Provider value={session}>
      <AppSlate
        title={t`Page`}
        containerProps={{ bg: "white" }}
        toolbarButtonSection={<PageBar />}
      >
        <PageNotice />
        <PageSheet />
      </AppSlate>
    </DataPageEditorSessionContext.Provider>
  );
}
