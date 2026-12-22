import { useEffect } from "react";
import { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import { areDashboardSeedVersionsEqual } from "@/views/DashboardApp/DashboardEditorStateManager/dashboardSeedVersionHelpers/dashboardSeedVersionHelpers";
import {
  clearFailedDashboardSave,
  subscribeToDashboardSaveSettlement,
} from "./dashboardSaveQueue";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEditorSeedVersion } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

/** An authoritative editor seed or recoverable pending document. */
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
        clearFailedDashboardSave({
          workspaceId: options.workspaceId,
          dashboardId,
        });
      }
    },
    [dashboardId, options.workspaceId, seed, state],
  );
}

function useDashboardSaveSubscription(
  options: Pick<RegisterActiveDashboardOptions, "dashboardId" | "dispatch">,
): void {
  const { dashboardId, dispatch } = options;
  useEffect(
    function registerActiveDashboard() {
      const unsubscribe = subscribeToDashboardSaveSettlement({
        dashboardId,
        listener: ({ entry, seedVersion, baseVersion, isConflict }) => {
          const payload = {
            dashboardId: entry.dashboardId,
            epoch: entry.epoch,
            savedData: entry.savedData,
          };
          if (seedVersion) {
            dispatch.markSaved({ ...payload, seedVersion, baseVersion });
          } else {
            dispatch.markSaveFailed({ ...payload, isConflict });
          }
        },
      });
      return () => {
        unsubscribe();
        dispatch.setActiveDashboard(undefined);
      };
    },
    [dashboardId, dispatch],
  );
}

/** Reconciles the seed and subscribes to its editor save settlements. */
export function useRegisterActiveDashboard(
  options: RegisterActiveDashboardOptions,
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
