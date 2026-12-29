import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { ReactNode } from "react";

/** Renders the DashboardEditorStateManager editor revision for unit tests. */
export function EditorRevisionProbe(): ReactNode {
  const { editorRevision } = DashboardEditorStateManager.useState();
  return <span data-testid="editor-revision">{String(editorRevision)}</span>;
}
