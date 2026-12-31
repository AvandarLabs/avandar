import { Flex } from "@mantine/core";
import { Puck } from "@puckeditor/core";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { CanvasAgGridStyles } from "@/views/DataPagesApp/DataPageEditorView/CanvasAgGridStyles";
import { DataPageEditorToolbar } from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorToolbar";
import { DATA_PAGE_EDITOR_INITIAL_PUCK_UI } from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorView.constants";
import css from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorView.module.css";
import { ShareOnlyAccessAlert } from "@/views/DataPagesApp/DataPageEditorView/ShareOnlyAccessAlert";
import { useFullWidthCanvasViewport } from "@/views/DataPagesApp/DataPageEditorView/useFullWidthCanvasViewport/useFullWidthCanvasViewport";
import { DataPageFilterStateManager } from "@/views/DataPagesApp/DataPageFilterStateManager/DataPageFilterStateManager";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AvaPageData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";
import type { DataPageEditorViewState } from "@/views/DataPagesApp/DataPageEditorView/DataPageEditorView";
import type { Data } from "@puckeditor/core";
import type { ReactElement } from "react";

type Props = {
  dataPage: DataPage.T;
  state: DataPageEditorViewState;
  workspaceSlug: string;
};

/** The Puck editor surface, its toolbar, and the shared-access notice. */
export function DataPageEditorContent(props: Readonly<Props>): ReactElement {
  const { dataPage, state, workspaceSlug } = props;
  const { onAction: onPuckAction, PuckOverride: FullWidthCanvasOverride } =
    useFullWidthCanvasViewport();

  return (
    <DataPageFilterStateManager.Provider>
      <AppSlate floatingToolbar>
        <Flex
          className={css.compactDataPageEditor}
          direction="column"
          h="100%"
          pt={40}
        >
          {state.isShareOnlyAccess ? <ShareOnlyAccessAlert /> : null}
          <Puck
            key={state.editorRevision}
            metadata={state.metadata}
            config={state.puckConfig}
            height="100%"
            ui={DATA_PAGE_EDITOR_INITIAL_PUCK_UI}
            data={state.editorData ?? state.initialEditorData}
            onChange={(data: Data) => {
              state.dispatch.updateEditorData(data as AvaPageData);
            }}
            onAction={onPuckAction}
            overrides={{
              iframe: CanvasAgGridStyles,
              puck: FullWidthCanvasOverride,
              headerActions: () => {
                return (
                  <DataPageEditorToolbar
                    dataPage={dataPage}
                    workspaceSlug={workspaceSlug}
                    hasUnsavedChanges={state.hasUnsavedChanges}
                    onSave={state.onSave}
                  />
                );
              },
            }}
          />
        </Flex>
      </AppSlate>
    </DataPageFilterStateManager.Provider>
  );
}
