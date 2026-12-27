import { DashboardSaveOrder } from "@/clients/dashboards/DashboardSaveOrder/DashboardSaveOrder";
import { DashboardColumnBindingPreparation } from "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation";
import { getDashboardTitleFromPuckData } from "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { QueryClient } from "@tanstack/react-query";
import type { RefObject } from "react";

/** Result tuple returned by `DashboardClient.useUpdate`. */
export type DashboardUpdateMutationResult = ReturnType<
  typeof DashboardClient.useUpdate
>;

/** Snapshot of editor state captured when a save request is queued. */
export type PendingSaveSnapshot = {
  editorData: AvaPageData | undefined;
  sequence: number;
};

/** Options for preparing and saving a dashboard document in sequence. */
export type SavePreparedDashboardOptions = {
  savedData: AvaPageData;
  dashboardId: Dashboard.Id;
  dashboardTitle: string;
  workspaceId: Dashboard.T["workspaceId"];
  queryClient: QueryClient;
  pendingSavesRef: RefObject<WeakMap<object, PendingSaveSnapshot>>;
  editorSnapshot: AvaPageData | undefined;
  sequence: number;
  saveDashboard: DashboardUpdateMutationResult[0];
  notifySaveFailure: (error: unknown) => void;
};

async function _prepareDocumentForSave(
  options: Readonly<Omit<SavePreparedDashboardOptions, "sequence">>,
): Promise<
  | Awaited<
      ReturnType<typeof DashboardColumnBindingPreparation.prepareDocument>
    >
  | undefined
> {
  try {
    return await DashboardColumnBindingPreparation.prepareDocument({
      data: options.savedData,
      auth: { auth: "workspace", workspaceId: options.workspaceId },
      queryClient: options.queryClient,
    });
  } catch (error: unknown) {
    options.notifySaveFailure(error);
    return undefined;
  }
}

/** Assigns the next sequence number and queues a dashboard save. */
export function enqueueDashboardSave(
  options: Readonly<Omit<SavePreparedDashboardOptions, "sequence">>,
): void {
  DashboardSaveOrder.enqueueLatestSave({
    dashboardId: options.dashboardId,
    prepare: () => {
      return _prepareDocumentForSave(options);
    },
    commit: async (preparedData, sequence) => {
      const variables = {
        id: options.dashboardId,
        data: {
          name:
            getDashboardTitleFromPuckData(options.savedData) ??
            options.dashboardTitle,
          config: preparedData as Dashboard.T["config"],
        },
      };
      options.pendingSavesRef.current.set(variables, {
        editorData: options.editorSnapshot,
        sequence,
      });
      if (options.saveDashboard.async) {
        await options.saveDashboard.async(variables);
      } else {
        await options.saveDashboard(variables);
      }
    },
  });
}

/** Waits for pending dashboard writes, with a ten-second deadline. */
export async function waitForDashboardSaves(
  dashboardId: Dashboard.Id,
): Promise<void> {
  await DashboardSaveOrder.waitForSaves(dashboardId);
}
