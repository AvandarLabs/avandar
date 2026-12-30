import { DATA_PAGE_TOOLBAR_BUTTON_SIZE } from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorView.constants";
import { DeleteDataPageButton } from "@/views/DataPagesApp/DataPageEditorView/DeleteDataPageButton";
import { ExportPdfButton } from "@/views/DataPagesApp/DataPageEditorView/ExportPdfButton";
import { SaveDataPageButton } from "@/views/DataPagesApp/DataPageEditorView/SaveDataPageButton/SaveDataPageButton";
import { ViewDataPageButton } from "@/views/DataPagesApp/DataPageEditorView/ViewDataPageButton";
import { DataPageShareButton } from "@/views/DataPagesApp/DataPageShareModal/DataPageShareButton";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaPageData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";
import type { ReactElement } from "react";

type Props = {
  dataPage: DataPage.T;
  workspaceSlug: string;
  hasUnsavedChanges: boolean;
  onSave: (data: AvaPageData) => void;
};

/** The editor's persistence and publication actions, in Puck's header slot. */
export function DataPageEditorToolbar({
  dataPage,
  workspaceSlug,
  hasUnsavedChanges,
  onSave,
}: Readonly<Props>): ReactElement {
  return (
    <>
      <SaveDataPageButton onSave={onSave} />
      <DataPageShareButton
        dataPage={dataPage}
        hasUnsavedChanges={hasUnsavedChanges}
        size={DATA_PAGE_TOOLBAR_BUTTON_SIZE}
      />
      <ViewDataPageButton
        workspaceSlug={workspaceSlug}
        dataPageId={dataPage.id}
        hasUnsavedChanges={hasUnsavedChanges}
      />
      <ExportPdfButton
        dataPage={dataPage}
        hasUnsavedChanges={hasUnsavedChanges}
      />
      <DeleteDataPageButton
        workspaceSlug={workspaceSlug}
        dataPageId={dataPage.id}
      />
    </>
  );
}
