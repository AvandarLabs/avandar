import type {
  ConfirmCardEditorHandle,
  ConfirmCardEditorSnapshot,
} from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/confirmAgentDashboardCard/deliverConfirmedDashboardEdit";

/**
 * The open editor's dashboard and content right now, or as the card last read
 * them when it cannot read them live.
 */
export function getLiveCardEditor(
  editor: ConfirmCardEditorHandle,
): ConfirmCardEditorSnapshot {
  return editor.getLiveEditorState?.() ?? editor;
}

/** True when the open dashboard editor shows this dashboard. */
export function isCardEditorOn(options: {
  editor: ConfirmCardEditorHandle;
  dashboardId: string;
}): boolean {
  const { editor, dashboardId } = options;
  return editor.bridge
    ? editor.bridge.getRoute().dashboardId === dashboardId
    : getLiveCardEditor(editor).activeDashboardId === dashboardId;
}

/** True when the open dashboard editor has changes the user has not saved. */
export function isCardEditorDirty(editor: ConfirmCardEditorHandle): boolean {
  return Boolean(
    editor.bridge?.isDirty?.() ?? getLiveCardEditor(editor).isDirty,
  );
}
