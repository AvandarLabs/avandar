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

/** Mutable per-dashboard save ordering state shared across queued saves. */
export type DashboardSaveOrderState = {
  nextSequence: number;
  latestSequenceByDashboard: Map<Dashboard.Id, number>;
  saveTailByDashboard: Map<Dashboard.Id, Promise<void>>;
};

/**
 * The dashboard that the content of an open editor is based on: the one that
 * was opened, and after a save the one that the save returned. A route refresh
 * does not replace the content, so it does not change this either.
 */
export type SeenDashboard = { dashboard: Dashboard.T };

/** Options for preparing and saving a dashboard document in sequence. */
export type SavePreparedDashboardOptions = {
  savedData: AvaPageData;
  dashboardId: Dashboard.Id;
  seenDashboard: SeenDashboard;
  dashboardTitle: string;
  workspaceId: Dashboard.T["workspaceId"];
  queryClient: QueryClient;
  pendingSavesRef: RefObject<WeakMap<object, PendingSaveSnapshot>>;
  editorSnapshot: AvaPageData | undefined;
  sequence: number;
  saveDashboard: DashboardUpdateMutationResult[0];
  notifySaveFailure: (error: unknown) => void;
  saveOrder: DashboardSaveOrderState;
};

type RunSaveMutationOptions = {
  dashboardId: Dashboard.Id;
  saveDashboard: DashboardUpdateMutationResult[0];
  saveTailByDashboard: Map<Dashboard.Id, Promise<void>>;
  seenDashboard: SeenDashboard;
  variables: {
    from: Dashboard.T;
    data: { name: string; config: Dashboard.T["config"] };
  };
};

async function _runSaveMutation(
  options: Readonly<RunSaveMutationOptions>,
): Promise<void> {
  const {
    dashboardId,
    saveDashboard,
    saveTailByDashboard,
    seenDashboard,
    variables,
  } = options;
  const mutation = (async () => {
    try {
      if (saveDashboard.async) {
        seenDashboard.dashboard = await saveDashboard.async(variables);
      } else {
        await saveDashboard(variables);
      }
    } catch {
      // Mutation errors are handled by the mutation hook.
    }
  })();
  saveTailByDashboard.set(dashboardId, mutation);
  await mutation;
  if (saveTailByDashboard.get(dashboardId) === mutation) {
    saveTailByDashboard.delete(dashboardId);
  }
}

/** Creates initial mutable per-dashboard save ordering state. */
export function createDashboardSaveOrderState(): DashboardSaveOrderState {
  return {
    nextSequence: 0,
    latestSequenceByDashboard: new Map<Dashboard.Id, number>(),
    saveTailByDashboard: new Map<Dashboard.Id, Promise<void>>(),
  };
}

async function _prepareDocumentForSave(
  options: Readonly<SavePreparedDashboardOptions>,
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

async function _prepareAndSaveDashboard(
  options: Readonly<SavePreparedDashboardOptions>,
): Promise<void> {
  const { dashboardId, sequence, saveOrder } = options;
  const { latestSequenceByDashboard, saveTailByDashboard } = saveOrder;
  const tail = saveTailByDashboard.get(dashboardId);
  if (tail) {
    await tail;
  }
  if (latestSequenceByDashboard.get(dashboardId) !== sequence) {
    return;
  }
  const preparedData = await _prepareDocumentForSave(options);
  if (
    preparedData === undefined ||
    latestSequenceByDashboard.get(dashboardId) !== sequence
  ) {
    return;
  }
  const variables = {
    from: options.seenDashboard.dashboard,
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
  await _runSaveMutation({
    dashboardId,
    saveDashboard: options.saveDashboard,
    saveTailByDashboard,
    seenDashboard: options.seenDashboard,
    variables,
  });
}

/** Assigns the next sequence number and queues a dashboard save. */
export function enqueueDashboardSave(
  options: Readonly<Omit<SavePreparedDashboardOptions, "sequence">>,
): void {
  const sequence = ++options.saveOrder.nextSequence;
  options.saveOrder.latestSequenceByDashboard.set(
    options.dashboardId,
    sequence,
  );
  void _prepareAndSaveDashboard({ ...options, sequence });
}
