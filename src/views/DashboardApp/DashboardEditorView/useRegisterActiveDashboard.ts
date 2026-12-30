import { useEffect } from "react";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import { areDashboardSeedVersionsEqual } from "@/views/DashboardApp/DashboardEditorStateManager/dashboardSeedVersionHelpers/dashboardSeedVersionHelpers";
import { DashboardSaveQueue } from "./DashboardSaveQueue/DashboardSaveQueue";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { SaveSettlement } from "./DashboardSaveQueue/DashboardSaveQueue.types";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEditorSeedVersion } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

/**
 * The document a dashboard editor opens with: the loaded row, or an unsaved
 * draft recovered from a pending or failed save. Built by `DashboardEditorView`
 * and handed to `useRegisterActiveDashboard`.
 */
export type DashboardEditorSeed = {
  editorData: AvaPageData;
  seedVersion: DashboardEditorSeedVersion;
  hasPendingSave: boolean;
  retireFailedSave?: boolean;
};

type RegisterActiveDashboardOptions = {
  dashboardId: Dashboard.Id;
  workspaceId: Dashboard.T["workspaceId"];
  seed: DashboardEditorSeed;
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
};

function useRetireAuthoritativeRecovery(
  options: RegisterActiveDashboardOptions,
): void {
  const { dashboardId, seed } = options;
  const state = DashboardEditorStateManager.useState();
  useEffect(
    function retireRecoveryAfterAuthoritativeSeed() {
      if (
        seed.retireFailedSave &&
        state.activeDashboardId === dashboardId &&
        !state.hasUnsavedChanges &&
        areDashboardSeedVersionsEqual({
          left: state.seedVersion,
          right: seed.seedVersion,
        })
      ) {
        DashboardSaveQueue.clearFailedDashboardSave({
          workspaceId: options.workspaceId,
          dashboardId,
        });
      }
    },
    [dashboardId, options.workspaceId, seed, state],
  );
}

function _dispatchSaveSettlement(options: {
  dispatch: RegisterActiveDashboardOptions["dispatch"];
  settlement: SaveSettlement;
}): void {
  const { dispatch, settlement } = options;
  const { entry, seedVersion, baseVersion } = settlement;
  const payload = {
    dashboardId: entry.dashboardId,
    epoch: entry.epoch,
    savedData: entry.savedData,
  };
  if (seedVersion) {
    dispatch.markSaved({
      ...payload,
      seedVersion,
      baseVersion,
      hasLaterPendingSave: settlement.hasLaterPendingSave,
    });
  } else {
    dispatch.markSaveFailed({ ...payload, isConflict: settlement.isConflict });
  }
}

function useDashboardSaveSubscription(
  options: Pick<RegisterActiveDashboardOptions, "dashboardId" | "dispatch">,
): void {
  const { dashboardId, dispatch } = options;
  useEffect(
    function subscribeToSaveSettlements() {
      const unsubscribe = DashboardSaveQueue.subscribeToDashboardSaveSettlement(
        {
          dashboardId,
          listener: (settlement) => {
            _dispatchSaveSettlement({ dispatch, settlement });
          },
        },
      );
      return () => {
        unsubscribe();
        dispatch.setActiveDashboard(undefined);
      };
    },
    [dashboardId, dispatch],
  );
}

/**
 * Registers this dashboard as the active editor in
 * `DashboardEditorStateManager` while it is mounted, and reflects finished
 * saves in that state. Called by `DashboardEditorView`.
 */
export function useRegisterActiveDashboard(
  options: Readonly<RegisterActiveDashboardOptions>,
): void {
  const { dashboardId, seed, dispatch } = options;
  useRetireAuthoritativeRecovery(options);
  useEffect(
    function reconcileDashboardSeed() {
      dispatch.setActiveDashboard({ dashboardId, ...seed });
    },
    [dashboardId, seed, dispatch],
  );
  useDashboardSaveSubscription({ dashboardId, dispatch });
}
