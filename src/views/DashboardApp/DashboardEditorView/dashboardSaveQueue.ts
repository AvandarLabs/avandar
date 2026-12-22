import { DashboardClient } from "@/clients/dashboards/DashboardClient/DashboardClient";
import { notifySuccess } from "@/utils/notifications/notify";
import { DashboardColumnBindingPreparation } from "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation";
import { getDashboardTitleFromPuckData } from "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type {
  DashboardEditorSeedVersion,
  DashboardEditorStateManager,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";
import type { QueryClient } from "@tanstack/react-query";

/** Full target and mutation context captured for one queued dashboard save. */
export type QueuedDashboardSave = Readonly<{
  workspaceId: Dashboard.T["workspaceId"];
  dashboardId: Dashboard.Id;
  dashboardTitle: string;
  seedVersion: DashboardEditorSeedVersion;
  conflictMessage: string;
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
  expectedVersion?: DashboardEditorSeedVersion;
};

const _saveQueuesByKey = new Map<string, SaveQueueSlot>();
const _trackedWritesByDashboard = new Map<string, Set<Promise<void>>>();
const _writeTailsByDashboard = new Map<string, Promise<void>>();
const _failedSavesByKey = new Map<string, QueuedDashboardSave>();

type SaveSettlement = {
  entry: QueuedDashboardSave;
  seedVersion?: DashboardEditorSeedVersion;
  baseVersion?: DashboardEditorSeedVersion;
};

const _settlementListeners = new Map<
  string,
  Set<(settlement: SaveSettlement) => void>
>();

function _queueKey(
  entry: Readonly<{ workspaceId: string; dashboardId: string }>,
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

/** Gets the persisted row fields used to detect an editor's stale base. */
export function getDashboardSeedVersion(
  dashboard: Readonly<DashboardEditorSeedVersion>,
): DashboardEditorSeedVersion {
  return {
    updatedAt: dashboard.updatedAt,
    snapshotRevision: dashboard.snapshotRevision,
    snapshotTransitionKind: dashboard.snapshotTransitionKind,
    snapshotTransitionRevision: dashboard.snapshotTransitionRevision,
  };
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
  const currentRow = await DashboardClient.getById({ id: entry.dashboardId });
  if (
    !currentRow ||
    JSON.stringify(getDashboardSeedVersion(currentRow)) !==
      JSON.stringify(expectedVersion)
  ) {
    throw new Error(entry.conflictMessage, {
      cause: "dashboard-save-conflict",
    });
  }
  const savedRow = await entry.saveAsync({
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
  return getDashboardSeedVersion(savedRow);
}

type CompleteSaveOptions = {
  key: string;
  slot: SaveQueueSlot;
  entry: QueuedDashboardSave;
  seedVersion: DashboardEditorSeedVersion;
  baseVersion: DashboardEditorSeedVersion;
};

function _completeSave(options: CompleteSaveOptions): void {
  const { key, slot, entry, seedVersion, baseVersion } = options;
  slot.expectedVersion = seedVersion;
  _failedSavesByKey.delete(key);
  entry.dispatch.markSaved({
    dashboardId: entry.dashboardId,
    epoch: entry.epoch,
    savedData: entry.savedData,
    baseVersion,
    seedVersion,
  });
  _settlementListeners.get(entry.dashboardId)?.forEach((listener) => {
    listener({ entry, seedVersion, baseVersion });
  });
  if (entry.isCurrentVisit()) {
    notifySuccess(entry.savedMessage);
  }
}

function _failSave(options: {
  key: string;
  entry: QueuedDashboardSave;
  error: unknown;
}): void {
  const { key, entry, error } = options;
  if (
    !(error instanceof Error && error.cause === "dashboard-save-conflict")
  ) {
    _failedSavesByKey.set(key, entry);
  }
  entry.dispatch.markSaveFailed({
    dashboardId: entry.dashboardId,
    epoch: entry.epoch,
    savedData: entry.savedData,
  });
  _settlementListeners.get(entry.dashboardId)?.forEach((listener) => {
    listener({ entry });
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
    const seedVersion = await runDashboardWrite({
      dashboardId: entry.dashboardId,
      work: () => {
        return _persistEntry({ entry, expectedVersion: baseVersion });
      },
    });
    _completeSave({ key, slot, entry, seedVersion, baseVersion });
  } catch (error: unknown) {
    _failSave({ key, entry, error });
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
 * Runs editor and card persistence one at a time for a dashboard, keeping the
 * editor's version check and full-document write together against local cards.
 */
export async function runDashboardWrite<T>(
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

/** Reports save settlement to a reopened `DashboardEditorView`. */
export function subscribeToDashboardSaveSettlement(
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

/**
 * Registers one saved-card write so dashboard loaders and later card attempts
 * wait for its settlement through `waitForPendingDashboardSaves`.
 */
export function trackDashboardWrite(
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
 * Returns the latest unconfirmed document and its base version for an editor
 * reopening during a save or after a failed save, keeping that draft retryable.
 */
export function getLatestPendingDashboardSnapshot(options: {
  workspaceId: string;
  dashboardId: string;
}): { data: AvaPageData; seedVersion: DashboardEditorSeedVersion } | undefined {
  const key = _queueKey(options);
  const slot = _saveQueuesByKey.get(key);
  const entry = slot?.queued ?? slot?.active ?? _failedSavesByKey.get(key);
  return entry
    ? {
        data: entry.savedData,
        seedVersion: slot?.expectedVersion ?? entry.seedVersion,
      }
    : undefined;
}

/** Clears all save queue slots; for tests only. */
export function resetDashboardSaveQueuesForTest(): void {
  _saveQueuesByKey.forEach((slot) => {
    slot.resolveSettled();
  });
  _saveQueuesByKey.clear();
  _trackedWritesByDashboard.clear();
  _writeTailsByDashboard.clear();
  _failedSavesByKey.clear();
  _settlementListeners.clear();
}
