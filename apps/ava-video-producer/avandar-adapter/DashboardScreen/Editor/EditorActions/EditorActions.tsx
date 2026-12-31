import { Button } from "@mantine/core";
import { IconShare, IconTrash } from "@tabler/icons-react";
import { SaveDataPageButton } from "@/views/DataPagesApp/DataPageEditorView/SaveDataPageButton/SaveDataPageButton";
import { ViewDataPageButton } from "@/views/DataPagesApp/DataPageEditorView/ViewDataPageButton";
import css from "./EditorActions.module.css";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

type Props = { dataPageId: DataPage.Id };
const _noop = () => {};
/**
 * Render the product draft actions; share and delete remain inactive fixtures.
 */
export function EditorActions({ dataPageId }: Readonly<Props>): ReactNode {
  return (
    <>
      <SaveDataPageButton onSave={_noop} />
      <Button
        size="compact-sm"
        variant="default"
        leftSection={<IconShare size={16} />}
      >
        Share
      </Button>
      <span
        data-video-target="dashboard-view"
        className={css.editorActionsViewAction}
      >
        <ViewDataPageButton
          workspaceSlug="avandar-labs"
          dataPageId={dataPageId}
          hasUnsavedChanges={false}
        />
      </span>
      <Button
        size="compact-sm"
        variant="light"
        color="danger"
        leftSection={<IconTrash size={16} />}
      >
        Delete
      </Button>
    </>
  );
}
