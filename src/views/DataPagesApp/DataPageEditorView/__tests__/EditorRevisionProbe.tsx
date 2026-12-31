import { DataPageEditorStateManager } from "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager";
import type { ReactNode } from "react";

/** Renders the DataPageEditorStateManager editor revision for unit tests. */
export function EditorRevisionProbe(): ReactNode {
  const { editorRevision } = DataPageEditorStateManager.useState();
  return <span data-testid="editor-revision">{String(editorRevision)}</span>;
}
