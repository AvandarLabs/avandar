import type { ApplyHostedDashboardEditOptions } from "./applyHostedDashboardEdit";
import type { DashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import type {
  DashboardEditBridge,
  DashboardEditDeliveryOutcome,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditBridgeContext";

type DeliverHostedEditResult = {
  outcome: DashboardEditDeliveryOutcome | "failed";
  blockCountAfter?: number;
  shouldLogAnalytics?: boolean;
};

type DeliverToBridgeOptions = {
  editOptions: ApplyHostedDashboardEditOptions;
  bridge: DashboardEditBridge;
  dashboardId: string;
  pendingId: string;
  edit: DashboardEdit;
};

async function _deliverToBridge(
  options: DeliverToBridgeOptions,
): Promise<DeliverHostedEditResult> {
  const { editOptions, bridge, dashboardId, pendingId, edit } = options;
  if (editOptions.editorRoute?.dashboardId !== dashboardId) {
    return { outcome: "stale" };
  }
  const { epoch } = editOptions.editorRoute;
  const outcome = await bridge.submit({
    dashboardId,
    epoch,
    pendingId,
    edit,
    isCurrent: () => {
      return !editOptions.isGenerationStale();
    },
    signal: editOptions.abortSignal,
  });
  const receipt = bridge.getReceipt?.({ epoch, pendingId });
  const isApplied = outcome === "applied" || outcome === "fallback";
  const shouldLogAnalytics =
    isApplied && (bridge.claimAnalytics?.({ epoch, pendingId }) ?? true);
  return {
    outcome,
    blockCountAfter: receipt?.blockCountAfter,
    shouldLogAnalytics,
  };
}

/** Delivers a hosted edit to the active bridge or compatibility dispatcher. */
export async function deliverHostedEdit(options: {
  editOptions: ApplyHostedDashboardEditOptions;
  dashboardId: string;
  pendingId: string;
  edit: DashboardEdit;
}): Promise<DeliverHostedEditResult> {
  const { editOptions, dashboardId, pendingId, edit } = options;
  if (editOptions.dashboardEditBridge) {
    return _deliverToBridge({
      ...options,
      bridge: editOptions.dashboardEditBridge,
    });
  }
  const dispatch = editOptions.dashboardEditorDispatch;
  if (dispatch.queuePendingEdit) {
    dispatch.queuePendingEdit({ dashboardId, pendingId, edit });
    return {
      outcome:
        edit.kind === "insert" &&
        "edge" in edit.placement &&
        edit.placement.fallback
          ? "fallback"
          : "applied",
    };
  }
  const isBottom =
    edit.kind === "insert" &&
    "edge" in edit.placement &&
    edit.placement.edge === "bottom";
  if (!isBottom) {
    return { outcome: "failed" };
  }
  dispatch.queuePendingBlock({ pendingId, block: edit.item, dashboardId });
  return { outcome: edit.placement.fallback ? "fallback" : "applied" };
}
