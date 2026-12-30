import type { AgentDashboardBlockData } from "@/components/ChatPanel/ChatThread/AgentDashboardBlockPart/AgentDashboardBlock";
import type { AgentDashboardCandidate } from "@/lib/agent/dataAgent/dashboards/getAgentDashboardTargetFromOptions";
import type { DashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import type {
  DashboardEditBridge,
  DashboardEditDeliveryOutcome,
  DashboardEditRoute,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";
import type {
  DashboardEditorAppState,
  DashboardEditorStateManager,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

/** What the dashboard editor holds at one moment of a card confirmation. */
export type ConfirmCardEditorSnapshot = {
  activeDashboardId: string | undefined;
  editorData: DashboardEditorAppState["editorData"];
  isDirty?: boolean;
};

/** Editor handle passed into dashboard card confirmation. */
export type ConfirmCardEditorHandle = ConfirmCardEditorSnapshot & {
  /** Reads the editor as it is now, for checks made after a wait. */
  getLiveEditorState?: () => ConfirmCardEditorSnapshot;
  dispatch: Pick<
    ReturnType<typeof DashboardEditorStateManager.useDispatch>,
    "queuePendingBlock"
  > &
    Partial<
      Pick<
        ReturnType<typeof DashboardEditorStateManager.useDispatch>,
        "queuePendingEdit"
      >
    >;
  bridge?: DashboardEditBridge;
};

/** Result of delivering a confirmed card edit to the open editor. */
export type EditorDeliveryResult = {
  outcome: DashboardEditDeliveryOutcome;
  blockCountAfter?: number;
  shouldLogAnalytics?: boolean;
};

function _deliverToLegacyDispatch(options: {
  card: AgentDashboardBlockData;
  dashboard: AgentDashboardCandidate;
  editor: ConfirmCardEditorHandle;
  edit: DashboardEdit;
}): EditorDeliveryResult {
  const { card, dashboard, editor, edit } = options;
  const pendingId = card.cardId;
  const dashboardId = dashboard.id;
  if (editor.dispatch.queuePendingEdit) {
    editor.dispatch.queuePendingEdit({ pendingId, edit, dashboardId });
    return { outcome: "applied" };
  }
  const isBottom =
    edit.kind === "insert" &&
    "edge" in edit.placement &&
    edit.placement.edge === "bottom";
  if (!isBottom) {
    return { outcome: "stale" };
  }
  editor.dispatch.queuePendingBlock({
    pendingId,
    block: edit.item,
    dashboardId,
  });
  return { outcome: "applied" };
}

type DeliverConfirmedDashboardEditOptions = {
  card: AgentDashboardBlockData;
  dashboard: AgentDashboardCandidate;
  editor: ConfirmCardEditorHandle;
  isCurrent?: () => boolean;
  edit: DashboardEdit;
  expectedEpoch?: number;
};

/** Delivers a confirmed card edit to the open editor via bridge or dispatch. */
export async function deliverConfirmedDashboardEdit(
  options: Readonly<DeliverConfirmedDashboardEditOptions>,
): Promise<EditorDeliveryResult> {
  const { card, dashboard, editor, isCurrent, edit, expectedEpoch } = options;
  if (!editor.bridge) {
    return _deliverToLegacyDispatch({ card, dashboard, editor, edit });
  }
  const bridge = editor.bridge;
  const isStillCurrent = (): boolean => {
    return isCurrent?.() ?? true;
  };
  const route = bridge.getRoute();
  const epoch = expectedEpoch ?? route.epoch;
  const routeMatches = (checkedRoute: DashboardEditRoute) => {
    return (
      isStillCurrent() &&
      checkedRoute.dashboardId === dashboard.id &&
      checkedRoute.epoch === epoch
    );
  };
  if (!routeMatches(route)) {
    return { outcome: "stale" };
  }
  const outcome = await bridge.submit({
    dashboardId: dashboard.id,
    epoch,
    pendingId: card.cardId,
    edit,
    isCurrent: () => {
      return routeMatches(bridge.getRoute());
    },
  });
  const key = { epoch, pendingId: card.cardId };
  const receipt = bridge.getReceipt?.(key);
  const applied = outcome === "applied" || outcome === "fallback";
  const shouldLogAnalytics = applied && (bridge.claimAnalytics?.(key) ?? true);
  return {
    outcome,
    blockCountAfter: receipt?.blockCountAfter,
    shouldLogAnalytics,
  };
}
