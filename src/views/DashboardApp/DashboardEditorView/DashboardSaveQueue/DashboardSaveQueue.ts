import { pick, prop } from "@avandar/utils";
import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { notifySuccess } from "@/utils/notifications/notify";
import { DashboardColumnBindingPreparation } from "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation";
import { getDashboardTitleFromPuckData } from "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type {
  QueuedDashboardSave,
  SaveQueueSlot,
  SaveSettlement,
} from "./DashboardSaveQueue.types";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEditorSeedVersion } from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

export type { QueuedDashboardSave } from "./DashboardSaveQueue.types";

type DashboardSaveKey = { workspaceId: string; dashboardId: string };

const _saveQueuesByKey = new Map<string, SaveQueueSlot>();
const _trackedWritesByDashboard = new Map<string, Set<Promise<void>>>();
const _writeTailsByDashboard = new Map<string, Promise<void>>();
const _failedSavesByKey = new Map<
  string,
  { savedData: AvaPageData; attemptedBaseVersion: DashboardEditorSeedVersion }
>();

const _settlementListeners = new Map<
  string,
  Set<(settlement: SaveSettlement) => void>
>();

function _queueKey(entry: Readonly<DashboardSaveKey>): string {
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

function _getDashboardSeedVersion(
  dashboard: Readonly<DashboardEditorSeedVersion>,
): DashboardEditorSeedVersion {
  return pick(dashboard, [
    "updatedAt",
    "snapshotRevision",
    "snapshotTransitionKind",
    "snapshotTransitionRevision",
  ]);
}

async function _persistEntry(options: {
  entry: QueuedDashboardSave;
  expectedVersion: DashboardEditorSeedVersion;
}): Promise<DashboardEditorSeedVersion> {
  const { entry, expectedVersion } = options;
  const preparedData = await DashboardColumnBindingPreparation.prepareDocument({
    data: entry.savedData,
    auth: { auth: "workspace", workspaceId: entry.workspaceId },
    queryClient: entry.queryClient,
  });
  const savedRow = await entry.saveIfUnchangedAsync({
    dashboardId: entry.dashboardId,
    expectedVersion,
    name:
      getDashboardTitleFromPuckData(entry.savedData) ?? entry.dashboardTitle,
    config: preparedData as Dashboard.T["config"],
  });
  if (!savedRow) {
    throw new Error(entry.conflictMessage, {
      cause: "dashboard-save-conflict",
    });
  }
  await Promise.all([
    entry.queryClient.invalidateQueries({
      queryKey: DashboardClient.QueryKeys.getAll(),
    }),
    entry.queryClient.invalidateQueries({
      queryKey: DashboardClient.QueryKeys.getById({ id: entry.dashboardId }),
    }),
  ]);
  return _getDashboardSeedVersion(savedRow);
}

function _completeSave(options: {
  slot: SaveQueueSlot;
  entry: QueuedDashboardSave;
  seedVersion: DashboardEditorSeedVersion;
  baseVersion: DashboardEditorSeedVersion;
}): void {
  const { slot, entry, seedVersion, baseVersion } = options;
  const hasLaterPendingSave = slot.queued !== undefined;
  slot.expectedVersion = seedVersion;
  _clearFailedDashboardSave(entry);
  entry.dispatch.markSaved({
    dashboardId: entry.dashboardId,
    epoch: entry.epoch,
    savedData: entry.savedData,
    baseVersion,
    seedVersion,
    hasLaterPendingSave,
  });
  _settlementListeners.get(entry.dashboardId)?.forEach((listener) => {
    listener({ entry, seedVersion, baseVersion, hasLaterPendingSave });
  });
  if (entry.isCurrentVisit()) {
    notifySuccess(entry.savedMessage);
  }
}

function _failSave(options: {
  key: string;
  entry: QueuedDashboardSave;
  error: unknown;
  baseVersion: DashboardEditorSeedVersion;
}): void {
  const { key, entry, error, baseVersion } = options;
  const isConflict =
    error instanceof Error && error.cause === "dashboard-save-conflict";
  if (isConflict) {
    _clearFailedDashboardSave(entry);
  } else {
    _failedSavesByKey.set(key, {
      savedData: entry.savedData,
      attemptedBaseVersion: baseVersion,
    });
  }
  entry.dispatch.markSaveFailed({
    dashboardId: entry.dashboardId,
    epoch: entry.epoch,
    savedData: entry.savedData,
    isConflict,
  });
  _settlementListeners.get(entry.dashboardId)?.forEach((listener) => {
    listener({ entry, isConflict });
  });
  entry.onError(error);
}

async function _drainSlot(options: {
  key: string;
  slot: SaveQueueSlot;
  entry: QueuedDashboardSave;
}): Promise<void> {
  const { key, slot, entry } = options;
  slot.inFlight = true;
  slot.active = entry;
  const baseVersion = slot.expectedVersion ?? entry.seedVersion;
  try {
    const seedVersion = await _runDashboardWrite({
      dashboardId: entry.dashboardId,
      work: () => {
        return _persistEntry({ entry, expectedVersion: baseVersion });
      },
    });
    _completeSave({ slot, entry, seedVersion, baseVersion });
  } catch (error: unknown) {
    _failSave({ key, entry, error, baseVersion });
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

function _enqueueDashboardSave(entry: QueuedDashboardSave): void {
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

async function _runDashboardWrite<T>(
  options: Readonly<{
    dashboardId: string;
    work: () => Promise<T>;
  }>,
): Promise<T> {
  const previous = _writeTailsByDashboard.get(options.dashboardId);
  const result = previous ? previous.then(options.work) : options.work();
  const settled = result.then(
    () => {},
    () => {},
  );
  _writeTailsByDashboard.set(options.dashboardId, settled);
  try {
    return await result;
  } finally {
    if (_writeTailsByDashboard.get(options.dashboardId) === settled) {
      _writeTailsByDashboard.delete(options.dashboardId);
    }
  }
}

function _subscribeToDashboardSaveSettlement(
  options: Readonly<{
    dashboardId: string;
    listener: (settlement: SaveSettlement) => void;
  }>,
): () => void {
  const listeners =
    _settlementListeners.get(options.dashboardId) ??
    new Set<(settlement: SaveSettlement) => void>();
  listeners.add(options.listener);
  _settlementListeners.set(options.dashboardId, listeners);
  return () => {
    listeners.delete(options.listener);
    if (
      listeners.size === 0 &&
      _settlementListeners.get(options.dashboardId) === listeners
    ) {
      _settlementListeners.delete(options.dashboardId);
    }
  };
}

function _trackDashboardWrite(
  options: Readonly<{
    dashboardId: string;
    work: Promise<unknown>;
  }>,
): Promise<void> {
  const writes =
    _trackedWritesByDashboard.get(options.dashboardId) ??
    new Set<Promise<void>>();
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

async function _waitForPendingDashboardSaves(
  dashboardId: string,
): Promise<void> {
  while (true) {
    const matching = [
      ...[..._saveQueuesByKey.values()]
        .filter((slot) => {
          return slot.dashboardId === dashboardId && slot.inFlight;
        })
        .map(prop("settled")),
      ...(_trackedWritesByDashboard.get(dashboardId) ?? []),
    ];
    if (matching.length === 0) {
      return;
    }
    await Promise.all(matching);
  }
}

function _getLatestPendingDashboardSnapshot(
  options: Readonly<DashboardSaveKey>,
): { data: AvaPageData; seedVersion: DashboardEditorSeedVersion } | undefined {
  const key = _queueKey(options);
  const slot = _saveQueuesByKey.get(key);
  const entry = slot?.queued ?? slot?.active;
  return entry
    ? {
        data: entry.savedData,
        seedVersion: slot?.expectedVersion ?? entry.seedVersion,
      }
    : _getFailedSnapshot(key);
}

function _getFailedSnapshot(
  key: string,
): ReturnType<typeof _getLatestPendingDashboardSnapshot> {
  const failed = _failedSavesByKey.get(key);
  return failed
    ? { data: failed.savedData, seedVersion: failed.attemptedBaseVersion }
    : undefined;
}

function _clearFailedDashboardSave(options: Readonly<DashboardSaveKey>): void {
  _failedSavesByKey.delete(_queueKey(options));
}

function _resetDashboardSaveQueuesForTest(): void {
  _saveQueuesByKey.forEach((slot) => {
    slot.resolveSettled();
  });
  _saveQueuesByKey.clear();
  _trackedWritesByDashboard.clear();
  _writeTailsByDashboard.clear();
  _failedSavesByKey.clear();
  _settlementListeners.clear();
}

/**
 * Coordinates writes to each dashboard for this browser session, so writes
 * to one dashboard run one at a time and readers can wait for them. Used by
 * the dashboard editor and its route loader, and by `saveDashboardEdit` when
 * chat saves an edit to a dashboard.
 */
export const DashboardSaveQueue = {
  /** Gets the persisted row fields used to detect an editor's stale base. */
  getSeedVersionFromDashboard: _getDashboardSeedVersion,

  /**
   * Serializes and coalesces dashboard saves per `(workspaceId, dashboardId)`
   * across visits so rapid saves on one dashboard stay ordered and saves to
   * different dashboards never cross-write.
   */
  enqueueDashboardSave: _enqueueDashboardSave,

  /**
   * Runs editor and card persistence one at a time for a dashboard, keeping the
   * editor's version check and full-document write together against local
   * cards.
   */
  runDashboardWrite: _runDashboardWrite,

  /** Reports save settlement to a reopened `DashboardEditorView`. */
  subscribeToDashboardSaveSettlement: _subscribeToDashboardSaveSettlement,

  /**
   * Registers one saved-card write so dashboard loaders and later card attempts
   * wait for its settlement through `waitForPendingDashboardSaves`.
   */
  trackDashboardWrite: _trackDashboardWrite,

  /**
   * Awaits editor saves and saved-card writes for `dashboardId` so loaders and
   * subsequent card attempts read the row after earlier writes settle.
   */
  waitForPendingDashboardSaves: _waitForPendingDashboardSaves,

  /**
   * Returns the latest unconfirmed document and its base version for an editor
   * reopening during a save or after a failed save, keeping that draft
   * retryable.
   */
  getLatestPendingDashboardSnapshot: _getLatestPendingDashboardSnapshot,

  /**
   * Retires recovery after success, conflict, or a newer loaded row wins
   * seeding.
   */
  clearFailedDashboardSave: _clearFailedDashboardSave,

  /** Clears all save queue slots. For tests only. */
  resetDashboardSaveQueuesForTest: _resetDashboardSaveQueuesForTest,
};
