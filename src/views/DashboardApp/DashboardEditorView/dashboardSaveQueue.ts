import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { notifySuccess } from "@/utils/notifications/notify";
import { DashboardColumnBindingPreparation } from "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation";
import { getDashboardTitleFromPuckData } from "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEditorStateManager } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { QueryClient } from "@tanstack/react-query";

/** Full target and mutation context captured for one queued dashboard save. */
export type QueuedDashboardSave = Readonly<{
  workspaceId: Dashboard.T["workspaceId"];
  dashboardId: Dashboard.Id;
  dashboardTitle: string;
  savedData: AvaPageData;
  epoch: number;
  savedMessage: string;
  queryClient: QueryClient;
  saveAsync: ReturnType<typeof DashboardClient.useUpdate>[0]["async"];
  dispatch: ReturnType<typeof DashboardEditorStateManager.useDispatch>;
  onError: (error: unknown) => void;
  isCurrentVisit: () => boolean;
}>;

type SaveQueueSlot = {
  dashboardId: string;
  inFlight: boolean;
  active: QueuedDashboardSave | undefined;
  queued: QueuedDashboardSave | undefined;
  settled: Promise<void>;
  resolveSettled: () => void;
};

const _saveQueuesByKey = new Map<string, SaveQueueSlot>();
const _trackedWritesByDashboard = new Map<string, Set<Promise<void>>>();

function _queueKey(
  entry: Pick<QueuedDashboardSave, "workspaceId" | "dashboardId">,
): string {
  return `${entry.workspaceId}:${entry.dashboardId}`;
}

function _createSlot(dashboardId: string): SaveQueueSlot {
  let resolveSettled = () => {};
  const settled = new Promise<void>((resolve) => {
    resolveSettled = resolve;
  });
  return {
    dashboardId,
    inFlight: false,
    active: undefined,
    queued: undefined,
    settled,
    resolveSettled,
  };
}

async function _persistEntry(entry: QueuedDashboardSave): Promise<void> {
  const preparedData = await DashboardColumnBindingPreparation.prepareDocument({
    data: entry.savedData,
    auth: { auth: "workspace", workspaceId: entry.workspaceId },
    queryClient: entry.queryClient,
  });
  await entry.saveAsync({
    id: entry.dashboardId,
    data: {
      name:
        getDashboardTitleFromPuckData(entry.savedData) ?? entry.dashboardTitle,
      config: preparedData as Dashboard.T["config"],
    },
  });
  await Promise.all([
    entry.queryClient.invalidateQueries({
      queryKey: DashboardClient.QueryKeys.getAll(),
    }),
    entry.queryClient.invalidateQueries({
      queryKey: DashboardClient.QueryKeys.getById({ id: entry.dashboardId }),
    }),
  ]);
}

async function _drainSlot(options: {
  key: string;
  slot: SaveQueueSlot;
  entry: QueuedDashboardSave;
}): Promise<void> {
  const { key, slot, entry } = options;
  slot.inFlight = true;
  slot.active = entry;
  try {
    await _persistEntry(entry);
    entry.dispatch.markSaved({
      dashboardId: entry.dashboardId,
      epoch: entry.epoch,
      savedData: entry.savedData,
    });
    if (entry.isCurrentVisit()) {
      notifySuccess(entry.savedMessage);
    }
  } catch (error: unknown) {
    entry.onError(error);
  } finally {
    const nextEntry = slot.queued;
    slot.queued = undefined;
    if (nextEntry) {
      void _drainSlot({ key, slot, entry: nextEntry });
    } else {
      slot.inFlight = false;
      slot.active = undefined;
      if (_saveQueuesByKey.get(key) === slot) {
        _saveQueuesByKey.delete(key);
      }
      slot.resolveSettled();
    }
  }
}

/**
 * Serializes and coalesces dashboard saves per `(workspaceId, dashboardId)`
 * across visits so rapid saves on one dashboard stay ordered and saves to
 * different dashboards never cross-write.
 */
export function enqueueDashboardSave(entry: QueuedDashboardSave): void {
  const key = _queueKey(entry);
  let slot = _saveQueuesByKey.get(key);
  if (!slot) {
    slot = _createSlot(entry.dashboardId);
    _saveQueuesByKey.set(key, slot);
  }
  if (slot.inFlight) {
    slot.queued = entry;
    return;
  }
  void _drainSlot({ key, slot, entry });
}

/**
 * Registers one saved-card write so dashboard loaders and later card attempts
 * wait for its settlement through `waitForPendingDashboardSaves`.
 */
export function trackDashboardWrite(options: {
  dashboardId: string;
  work: Promise<unknown>;
}): Promise<void> {
  const writes =
    _trackedWritesByDashboard.get(options.dashboardId) ?? new Set<Promise<void>>();
  _trackedWritesByDashboard.set(options.dashboardId, writes);
  const tracked = options.work
    .then(
      () => {},
      () => {},
    )
    .finally(() => {
      writes.delete(tracked);
      if (
        writes.size === 0 &&
        _trackedWritesByDashboard.get(options.dashboardId) === writes
      ) {
        _trackedWritesByDashboard.delete(options.dashboardId);
      }
    });
  writes.add(tracked);
  return tracked;
}

/**
 * Awaits editor saves and saved-card writes for `dashboardId` so loaders and
 * subsequent card attempts read the row after earlier writes settle.
 */
export async function waitForPendingDashboardSaves(
  dashboardId: string,
): Promise<void> {
  while (true) {
    const matching = [
      ...[..._saveQueuesByKey.values()]
        .filter((slot) => {
          return slot.dashboardId === dashboardId && slot.inFlight;
        })
        .map((slot) => {
          return slot.settled;
        }),
      ...(_trackedWritesByDashboard.get(dashboardId) ?? []),
    ];
    if (matching.length === 0) {
      return;
    }
    await Promise.all(matching);
  }
}

/**
 * Returns the latest pending document for `(workspaceId, dashboardId)`
 * if an editor save has not finished committing yet, preventing a reopened
 * editor from seeding stale config over that pending write.
 */
export function getLatestPendingDashboardSnapshot(options: {
  workspaceId: string;
  dashboardId: string;
}): AvaPageData | undefined {
  const slot = _saveQueuesByKey.get(_queueKey(options as QueuedDashboardSave));
  return slot?.queued?.savedData ?? slot?.active?.savedData;
}

/** Clears all save queue slots; for tests only. */
export function resetDashboardSaveQueuesForTest(): void {
  _saveQueuesByKey.forEach((slot) => {
    slot.resolveSettled();
  });
  _saveQueuesByKey.clear();
  _trackedWritesByDashboard.clear();
}
