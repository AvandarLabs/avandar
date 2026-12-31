import { Flex } from "@mantine/core";
import { Puck } from "@puckeditor/core";
import { AppSlate } from "@/components/layouts/AppSlate/AppSlate";
import { CanvasAgGridStyles } from "@/views/DashboardApp/DashboardEditorView/CanvasAgGridStyles";
import { DashboardEditorToolbar } from "@/views/DashboardApp/DashboardEditorView/DashboardEditorToolbar";
import { DASHBOARD_EDITOR_INITIAL_PUCK_UI } from "@/views/DashboardApp/DashboardEditorView/DashboardEditorView.constants";
import css from "@/views/DashboardApp/DashboardEditorView/DashboardEditorView.module.css";
import { ShareOnlyAccessAlert } from "@/views/DashboardApp/DashboardEditorView/ShareOnlyAccessAlert";
import { useFullWidthCanvasViewport } from "@/views/DashboardApp/DashboardEditorView/useFullWidthCanvasViewport/useFullWidthCanvasViewport";
import { DashboardFilterStateManager } from "@/views/DashboardApp/DashboardFilterStateManager/DashboardFilterStateManager";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEditorViewState } from "@/views/DashboardApp/DashboardEditorView/DashboardEditorView";
import type { Data } from "@puckeditor/core";
import type { ReactElement } from "react";

type Props = {
  dashboard: Dashboard.T;
  state: DashboardEditorViewState;
  workspaceSlug: string;
};

function _makePuckOverrides(options: {
  dashboard: Dashboard.T;
  workspaceSlug: string;
  state: DashboardEditorViewState;
  puckOverride: ReturnType<typeof useFullWidthCanvasViewport>["PuckOverride"];
}) {
  return {
    iframe: CanvasAgGridStyles,
    puck: options.puckOverride,
    headerActions: () => {
      return (
        <DashboardEditorToolbar
          dashboard={options.dashboard}
          workspaceSlug={options.workspaceSlug}
          hasUnsavedChanges={options.state.hasUnsavedChanges}
          onSave={options.state.onSave}
        />
      );
    },
  };
}

/** The Puck editor surface, its toolbar, and the shared-access notice. */
export function DashboardEditorContent(props: Readonly<Props>): ReactElement {
  const { dashboard, state, workspaceSlug } = props;
  const { onAction: onPuckAction, PuckOverride: FullWidthCanvasOverride } =
    useFullWidthCanvasViewport();

  return (
    <DashboardFilterStateManager.Provider>
      <AppSlate floatingToolbar>
        <Flex
          className={css.compactDashboardEditor}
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
            ui={DASHBOARD_EDITOR_INITIAL_PUCK_UI}
            data={state.editorData ?? state.initialEditorData}
            onChange={(data: Data) => {
              state.dispatch.updateEditorData({
                dashboardId: dashboard.id,
                revision: state.editorRevision,
                editorData: data as AvaPageData,
              });
            }}
            onAction={onPuckAction}
            overrides={_makePuckOverrides({
              dashboard,
              workspaceSlug,
              state,
              puckOverride: FullWidthCanvasOverride,
            })}
          />
        </Flex>
      </AppSlate>
    </DashboardFilterStateManager.Provider>
  );
}
