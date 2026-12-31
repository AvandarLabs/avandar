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

type DeliverHostedEditOptions = {
  editOptions: Readonly<ApplyHostedDashboardEditOptions>;
  dashboardId: string;
  pendingId: string;
  edit: DashboardEdit;
};

type DeliverToBridgeOptions = DeliverHostedEditOptions & {
  bridge: DashboardEditBridge;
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

/**
 * Puts a hosted chat edit into the open dashboard editor as an unsaved change
 * and returns the outcome. Called by `applyHostedDashboardEdit` once a rename
 * or block insert is ready for the editor.
 */
export async function deliverHostedEdit(
  options: Readonly<DeliverHostedEditOptions>,
): Promise<DeliverHostedEditResult> {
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
