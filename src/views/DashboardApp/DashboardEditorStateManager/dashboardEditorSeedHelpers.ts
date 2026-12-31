import {
  areJsonValuesEqual,
  makeStaleReceiptsFromEdits,
  foldPendingEdits,
} from "@/views/DashboardApp/DashboardEditorStateManager/dashboardEditorPendingHelpers";
import {
  areDashboardSeedDocumentsEqual,
  areDashboardSeedVersionsEqual,
} from "@/views/DashboardApp/DashboardEditorStateManager/dashboardSeedVersionHelpers/dashboardSeedVersionHelpers";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type {
  DashboardEditorAppState,
  DashboardEditorPendingEdit,
  DashboardEditorSeedVersion,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

/**
 * A row seed supplied to `DashboardEditorStateManager.setActiveDashboard` when
 * the editor opens or refreshes a dashboard.
 */
export type ActiveDashboardSeed = {
  dashboardId: string;
  editorData: AvaPageData;
  seedVersion?: DashboardEditorSeedVersion;
  hasPendingSave?: boolean;
};

type MarkSavedOptions = {
  dashboardId: string;
  epoch: number;
  savedData: AvaPageData;
  seedVersion?: DashboardEditorSeedVersion;
  baseVersion?: DashboardEditorSeedVersion;
  hasLaterPendingSave?: boolean;
};

function _filterPendingEditsForDashboard(options: {
  pendingEdits: readonly DashboardEditorPendingEdit[];
  dashboardId: string;
  currentEpoch: number;
}): DashboardEditorPendingEdit[] {
  return options.pendingEdits.filter((pending) => {
    const matchesDashboard =
      pending.dashboardId === undefined ||
      pending.dashboardId === options.dashboardId;
    const matchesEpoch =
      pending.epoch === undefined ||
      options.currentEpoch === 0 ||
      pending.epoch === options.currentEpoch;
    return matchesDashboard && matchesEpoch;
  });
}

function _foldActiveDashboard(options: {
  state: DashboardEditorAppState;
  activeDashboard: ActiveDashboardSeed;
}) {
  const { state, activeDashboard } = options;
  const allPending = state.pendingEdits ?? [];
  const pendingEdits = _filterPendingEditsForDashboard({
    pendingEdits: allPending,
    dashboardId: activeDashboard.dashboardId,
    currentEpoch: state.routeEpoch ?? 0,
  });
  const keptSet = new Set(pendingEdits);
  const dropped = makeStaleReceiptsFromEdits(
    allPending.filter((pendingEdit) => {
      return !keptSet.has(pendingEdit);
    }),
  );
  const folded = foldPendingEdits({
    dashboardId: activeDashboard.dashboardId,
    initialData: activeDashboard.editorData,
    pendingEdits,
  });
  return { pendingEdits, dropped, folded };
}

/** Applies a versioned seed and its pending edits for `setActiveDashboard`. */
export function activateDashboardSeed(
  options: Readonly<{
    state: DashboardEditorAppState;
    activeDashboard: ActiveDashboardSeed;
  }>,
): DashboardEditorAppState {
  const { state, activeDashboard } = options;
  if (
    state.routeDashboardId !== undefined &&
    state.routeDashboardId !== activeDashboard.dashboardId
  ) {
    return state;
  }
  const { pendingEdits, dropped, folded } = _foldActiveDashboard(options);
  return {
    ...state,
    activeDashboardId: activeDashboard.dashboardId,
    editorData: folded.data,
    hasUnsavedChanges: folded.anyChanged || !!activeDashboard.hasPendingSave,
    seedVersion: activeDashboard.seedVersion,
    pendingSaveData: activeDashboard.hasPendingSave
      ? activeDashboard.editorData
      : undefined,
    pendingRecoveryProvisional: activeDashboard.hasPendingSave
      ? true
      : undefined,
    editorRevision: state.editorRevision + 1,
    appendedBlockIds: folded.appliedIds,
    pendingBlocks: [],
    pendingEdits,
    editReceipts: {
      ...dropped,
      ...(state.editReceipts ?? {}),
      ...folded.receipts,
    },
  };
}

/**
 * Applies a newer row of the open dashboard for `setActiveDashboard`. A row
 * that only brings a publish or access change keeps the open editor, because
 * activating a seed remounts Puck and drops its undo history.
 */
export function refreshDashboardSeed(
  options: Readonly<{
    state: DashboardEditorAppState;
    activeDashboard: ActiveDashboardSeed;
  }>,
): DashboardEditorAppState {
  const { state, activeDashboard } = options;
  return !state.hasUnsavedChanges &&
    state.seedVersion &&
    activeDashboard.seedVersion &&
    areDashboardSeedDocumentsEqual({
      left: activeDashboard.seedVersion,
      right: state.seedVersion,
    })
    ? { ...state, seedVersion: activeDashboard.seedVersion }
    : activateDashboardSeed(options);
}

function _savedSeedVersion(options: {
  state: DashboardEditorAppState;
  payload: MarkSavedOptions;
}): DashboardEditorSeedVersion | undefined {
  const { state, payload } = options;
  const seedVersion =
    payload.seedVersion &&
    (!state.seedVersion ||
      areDashboardSeedVersionsEqual({
        left: state.seedVersion,
        right: payload.baseVersion,
      }))
      ? payload.seedVersion
      : state.seedVersion;
  return seedVersion;
}

function _isSaveOutsideVisit(options: {
  state: DashboardEditorAppState;
  payload: MarkSavedOptions;
  matchesPendingSnapshot: boolean;
}): boolean {
  const { state, payload, matchesPendingSnapshot } = options;
  const currentEpoch = state.routeEpoch ?? 0;
  const wrongDashboard = state.activeDashboardId !== payload.dashboardId;
  const wrongEpoch =
    currentEpoch > 0 && payload.epoch > 0 && currentEpoch !== payload.epoch;
  const matchesBase =
    !!payload.baseVersion &&
    areDashboardSeedVersionsEqual({
      left: state.seedVersion,
      right: payload.baseVersion,
    });
  return (
    wrongDashboard || (wrongEpoch && !matchesPendingSnapshot && !matchesBase)
  );
}

function _clearSavedChanges(
  state: DashboardEditorAppState,
): DashboardEditorAppState {
  return {
    ...state,
    hasUnsavedChanges: false,
    pendingBlocks: [],
    pendingEdits: [],
  };
}

function _canClearSavedChanges(options: {
  state: DashboardEditorAppState;
  payload: MarkSavedOptions;
  matchesPendingSnapshot: boolean;
}): boolean {
  const { state, payload, matchesPendingSnapshot } = options;
  const draftMovedOn = !areJsonValuesEqual({
    left: state.editorData,
    right: payload.savedData,
  });
  const isOwnVisitSave =
    payload.epoch > 0 && payload.epoch === (state.routeEpoch ?? 0);
  return (
    !draftMovedOn &&
    !payload.hasLaterPendingSave &&
    (state.pendingSaveData === undefined ||
      matchesPendingSnapshot ||
      isOwnVisitSave)
  );
}

/** Reconciles a completed save for `DashboardEditorStateManager.markSaved`. */
export function markDashboardSaved(
  state: DashboardEditorAppState,
  payload?: MarkSavedOptions,
): DashboardEditorAppState {
  if (payload) {
    const matchesPendingSnapshot = areJsonValuesEqual({
      left: state.pendingSaveData,
      right: payload.savedData,
    });
    if (_isSaveOutsideVisit({ state, payload, matchesPendingSnapshot })) {
      return state;
    }
    const seedVersion = _savedSeedVersion({ state, payload });
    if (!_canClearSavedChanges({ state, payload, matchesPendingSnapshot })) {
      return {
        ...state,
        seedVersion,
        pendingSaveData: matchesPendingSnapshot
          ? undefined
          : state.pendingSaveData,
      };
    }
    return _clearSavedChanges({
      ...state,
      seedVersion,
      pendingSaveData: undefined,
    });
  }
  return _clearSavedChanges(state);
}
