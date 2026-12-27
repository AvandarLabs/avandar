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

/**
 * The order of every dashboard's saves, kept for as long as the app is open.
 * A save can outlive the editor that asked for it, so an editor opened later
 * for the same dashboard has to queue behind it.
 */
const DASHBOARD_SAVE_ORDER = {
  nextSequence: 0,
  latestSequenceByDashboard: new Map<Dashboard.Id, number>(),
  latestSaveByDashboard: new Map<Dashboard.Id, Promise<void>>(),
  saveTailByDashboard: new Map<Dashboard.Id, Promise<void>>(),
};

/** How long opening an editor waits for a save that does not finish. */
const MAX_SAVE_WAIT_MS = 10_000;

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

async function _runSaveMutation(
  options: Readonly<{
    dashboardId: Dashboard.Id;
    saveDashboard: DashboardUpdateMutationResult[0];
    variables: {
      id: Dashboard.Id;
      data: { name: string; config: Dashboard.T["config"] };
    };
  }>,
): Promise<void> {
  const { dashboardId, saveDashboard, variables } = options;
  const { saveTailByDashboard } = DASHBOARD_SAVE_ORDER;
  const mutation = (async () => {
    try {
      if (saveDashboard.async) {
        await saveDashboard.async(variables);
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
  const { dashboardId, sequence } = options;
  const { latestSequenceByDashboard, saveTailByDashboard } =
    DASHBOARD_SAVE_ORDER;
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
    id: dashboardId,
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
    variables,
  });
}

/** Assigns the next sequence number and queues a dashboard save. */
export function enqueueDashboardSave(
  options: Readonly<Omit<SavePreparedDashboardOptions, "sequence">>,
): void {
  const { dashboardId } = options;
  const sequence = ++DASHBOARD_SAVE_ORDER.nextSequence;
  DASHBOARD_SAVE_ORDER.latestSequenceByDashboard.set(dashboardId, sequence);
  DASHBOARD_SAVE_ORDER.latestSaveByDashboard.set(
    dashboardId,
    _prepareAndSaveDashboard({ ...options, sequence }),
  );
}

/**
 * Waits until no save of the dashboard is running, or for ten seconds. The
 * latest save is enough: it starts after the one being sent, and an earlier
 * one that is not being sent yet is dropped.
 */
export async function waitForDashboardSaves(
  dashboardId: Dashboard.Id,
): Promise<void> {
  const latestSave =
    DASHBOARD_SAVE_ORDER.latestSaveByDashboard.get(dashboardId);
  if (latestSave === undefined) {
    return;
  }
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let hasTimedOut = false;
  const timeout = new Promise<void>((resolve) => {
    timeoutId = setTimeout(() => {
      hasTimedOut = true;
      resolve();
    }, MAX_SAVE_WAIT_MS);
  });
  const waitForLatestSave = async (
    pendingSave: Promise<void>,
  ): Promise<void> => {
    await Promise.race([Promise.allSettled([pendingSave]), timeout]);
    const nextSave =
      DASHBOARD_SAVE_ORDER.latestSaveByDashboard.get(dashboardId);
    if (!hasTimedOut && nextSave !== undefined && nextSave !== pendingSave) {
      await waitForLatestSave(nextSave);
    }
  };
  await waitForLatestSave(latestSave);
  clearTimeout(timeoutId);
}
