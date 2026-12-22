import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ReactElement } from "react";

/** Exposes actual editor seed and revision to the route-level regressions. */
export function DashboardEditorReentryStateProbe(): ReactElement {
  const state = DashboardEditorStateManager.useState();
  return (
    <div>
      <div data-testid="seed-version">{JSON.stringify(state.seedVersion)}</div>
      <div data-testid="editor-revision">{state.editorRevision}</div>
      <div data-testid="active-dashboard">{state.activeDashboardId}</div>
      <div data-testid="editor-data">{JSON.stringify(state.editorData)}</div>
      <div data-testid="pending-save-data">
        {JSON.stringify(state.pendingSaveData)}
      </div>
    </div>
  );
}
