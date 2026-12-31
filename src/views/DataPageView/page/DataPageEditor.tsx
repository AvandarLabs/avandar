import { useLingui } from "@lingui/react/macro";
import { useMemo } from "react";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { DataPageEditorSessionContext } from "@/views/DataPageView/page/DataPageEditorSession";
import { PageBar } from "@/views/DataPageView/page/PageBar/PageBar";
import { PageNotice } from "@/views/DataPageView/page/PageNotice";
import { PageSheet } from "@/views/DataPageView/page/PageSheet/PageSheet";
import { useDataPageEditor } from "@/views/DataPageView/page/useDataPageEditor";
import { useDataPageSaving } from "@/views/DataPageView/storage/useDataPageSaving/useDataPageSaving";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { DataPageStore } from "@/views/DataPageView/storage/DataPageStore.types";
import type { ReactNode } from "react";

type Props = {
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
}: Props): ReactNode {
  const { t } = useLingui();
  const { editor, widgetHosts, interactions } = useDataPageEditor({
    document: pageDocument,
    ariaLabel: t`Page content`,
    isReadOnly,
    onEnterTitle: () => {
      document.querySelector<HTMLElement>("[data-page-title]")?.focus();
    },
  });
  const saving = useDataPageSaving({ editor, store, revision, isReadOnly });
  const session = useMemo(() => {
    return { editor, widgetHosts, interactions, saving, isReadOnly };
  }, [editor, widgetHosts, interactions, saving, isReadOnly]);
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
