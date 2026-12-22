import { createAppStateManager } from "@/lib/utils/state/createAppStateManager/createAppStateManager";
import {
  applyOrBufferPendingEdit,
  areJsonValuesEqual,
  buildStaleReceipts,
  foldPendingEdits,
  isGuardedUpdatePayload,
  makeDashboardEditReceiptKey,
} from "@/views/DashboardApp/DashboardEditorStateManager/dashboardEditorPendingHelpers";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import type { Dashboard } from "$/models/Dashboard/Dashboard";

export { makeDashboardEditReceiptKey };

/** Persisted row identity used by editor seeds and queued saves. */
export type DashboardEditorSeedVersion = Pick<
  Dashboard.T,
  | "updatedAt"
  | "snapshotRevision"
  | "snapshotTransitionKind"
  | "snapshotTransitionRevision"
>;

type ActiveDashboardSeed = {
  dashboardId: string;
  editorData: AvaPageData;
  seedVersion?: DashboardEditorSeedVersion;
  hasPendingSave?: boolean;
};

/** Outcome recorded for a submitted dashboard edit. */
export type DashboardEditOutcome =
  | "applied"
  | "unchanged"
  | "fallback"
  | "stale";

/** Queued chat edit waiting for or applied to the active dashboard draft. */
export type DashboardEditorPendingEdit = {
  readonly edit: DashboardEdit;
  readonly pendingId: string;
  readonly dashboardId?: string | undefined;
  readonly epoch?: number | undefined;
};

/** Committed reducer receipt for one pending dashboard edit. */
export type DashboardEditReceipt = {
  readonly pendingId: string;
  readonly dashboardId: string;
  readonly epoch?: number | undefined;
  readonly outcome: DashboardEditOutcome;
  readonly blockCountAfter?: number | undefined;
};

/** Payload accepted by `updateEditorData`, with optional stale-echo guard. */
export type UpdateEditorDataPayload =
  | AvaPageData
  | {
      readonly dashboardId: string;
      readonly revision: number;
      readonly editorData: AvaPageData;
    };

/** Public type for dashboard editor pending block (bottom-insert adapter). */
export type DashboardEditorPendingBlock = {
  block: AvaPageData["content"][number];
  pendingId: string;
  dashboardId?: string | undefined;
};

/** Public type for dashboard editor app state. */
export type DashboardEditorAppState = {
  activeDashboardId: string | undefined;
  editorData: AvaPageData | undefined;
  hasUnsavedChanges: boolean;
  editorRevision: number;
  appendedBlockIds: readonly string[];
  pendingBlocks?: readonly DashboardEditorPendingBlock[];
  pendingEdits?: readonly DashboardEditorPendingEdit[];
  editReceipts?: Readonly<Record<string, DashboardEditReceipt>>;
  routeDashboardId?: string | undefined;
  routeEpoch?: number;
  seedVersion?: DashboardEditorSeedVersion | undefined;
  pendingSaveData?: AvaPageData | undefined;
};

const INITIAL_STATE: DashboardEditorAppState = {
  activeDashboardId: undefined,
  editorData: undefined,
  hasUnsavedChanges: false,
  editorRevision: 0,
  appendedBlockIds: [],
  pendingBlocks: [],
  pendingEdits: [],
  editReceipts: {},
  routeDashboardId: undefined,
  routeEpoch: 0,
};

function _filterPendingEditsForDashboard(options: {
  pendingEdits: readonly DashboardEditorPendingEdit[];
  dashboardId: string;
  currentEpoch: number;
}): readonly DashboardEditorPendingEdit[] {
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

function _activateDashboard(options: {
  state: DashboardEditorAppState;
  activeDashboard: ActiveDashboardSeed;
}): DashboardEditorAppState {
  const { state, activeDashboard } = options;
  if (
    state.routeDashboardId !== undefined &&
    state.routeDashboardId !== activeDashboard.dashboardId
  ) {
    return state;
  }
  const allPending = state.pendingEdits ?? [];
  const pendingEdits = _filterPendingEditsForDashboard({
    pendingEdits: allPending,
    dashboardId: activeDashboard.dashboardId,
    currentEpoch: state.routeEpoch ?? 0,
  });
  const keptSet = new Set(pendingEdits);
  const dropped = buildStaleReceipts(
    allPending.filter((p) => {
      return !keptSet.has(p);
    }),
  );
  const folded = foldPendingEdits({
    dashboardId: activeDashboard.dashboardId,
    initialData: activeDashboard.editorData,
    pendingEdits,
  });
  return {
    ...state,
    activeDashboardId: activeDashboard.dashboardId,
    editorData: folded.data,
    hasUnsavedChanges: folded.anyChanged || !!activeDashboard.hasPendingSave,
    seedVersion: activeDashboard.seedVersion,
    pendingSaveData: activeDashboard.hasPendingSave
      ? activeDashboard.editorData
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

function _setEditorRoute(
  state: DashboardEditorAppState,
  route: { dashboardId: string | undefined; epoch: number },
): DashboardEditorAppState {
  if (
    state.routeDashboardId === route.dashboardId &&
    (state.routeEpoch ?? 0) === route.epoch
  ) {
    return state;
  }
  // Same-commit initial mount: child registered before parent route effect.
  const isInitialMatchingMount =
    (state.routeEpoch ?? 0) === 0 &&
    state.routeDashboardId === undefined &&
    route.dashboardId !== undefined &&
    state.activeDashboardId === route.dashboardId;
  if (isInitialMatchingMount) {
    return {
      ...state,
      routeDashboardId: route.dashboardId,
      routeEpoch: route.epoch,
    };
  }
  return {
    ...state,
    routeDashboardId: route.dashboardId,
    routeEpoch: route.epoch,
    activeDashboardId: undefined,
    editorData: undefined,
    hasUnsavedChanges: false,
    seedVersion: undefined,
    pendingSaveData: undefined,
    appendedBlockIds: [],
    pendingBlocks: [],
    pendingEdits: [],
    editReceipts: {},
  };
}

/**
 * Workspace-scoped state for the currently-active dashboard editor. Lets the
 * chat panel push generated P-blocks and title edits into the dashboard
 * without depending on the editor instance directly.
 */
export const DashboardEditorStateManager = createAppStateManager({
  name: "DashboardEditor",
  initialState: INITIAL_STATE,
  actions: {
    /** Records the committed editor route and visit epoch. */
    setEditorRoute: _setEditorRoute,

    /** Register the dashboard whose editor is currently visible. */
    setActiveDashboard: (
      state: DashboardEditorAppState,
      activeDashboard:
        | ActiveDashboardSeed
        | undefined,
    ): DashboardEditorAppState => {
      if (state.activeDashboardId === activeDashboard?.dashboardId) {
        // Keep every fractional digit of the persisted ISO timestamp.
        if (
          activeDashboard?.seedVersion &&
          !state.hasUnsavedChanges &&
          (!state.seedVersion ||
            activeDashboard.seedVersion.updatedAt > state.seedVersion.updatedAt)
        ) {
          return _activateDashboard({ state, activeDashboard });
        }
        return state;
      }
      if (!activeDashboard) {
        return {
          ...state,
          activeDashboardId: undefined,
          editorData: undefined,
          hasUnsavedChanges: false,
          seedVersion: undefined,
          pendingSaveData: undefined,
          editorRevision: state.editorRevision + 1,
          appendedBlockIds: [],
        };
      }
      return _activateDashboard({ state, activeDashboard });
    },

    /** Apply or buffer an ordered chat edit (rename or positioned insert). */
    queuePendingEdit: (
      state: DashboardEditorAppState,
      pendingEdit: DashboardEditorPendingEdit,
    ): DashboardEditorAppState => {
      return applyOrBufferPendingEdit({ state, pendingEdit });
    },

    /** Removes a buffered edit before mount when aborted or superseded. */
    cancelPendingEdit: (
      state: DashboardEditorAppState,
      payload: {
        pendingId: string;
        dashboardId?: string | undefined;
        epoch?: number | undefined;
      },
    ): DashboardEditorAppState => {
      const pendingEdits = state.pendingEdits ?? [];
      const removed: DashboardEditorPendingEdit[] = [];
      const nextEdits = pendingEdits.filter((pending) => {
        if (pending.pendingId !== payload.pendingId) {
          return true;
        }
        const sameDash =
          payload.dashboardId === undefined ||
          pending.dashboardId === payload.dashboardId;
        const sameEpoch =
          payload.epoch === undefined || pending.epoch === payload.epoch;
        if (sameDash && sameEpoch) {
          removed.push(pending);
          return false;
        }
        return true;
      });
      if (removed.length === 0) {
        return state;
      }
      return {
        ...state,
        pendingEdits: nextEdits,
        editReceipts: {
          ...buildStaleReceipts(removed),
          ...(state.editReceipts ?? {}),
        },
      };
    },

    /** Append a generated block (thin bottom-insert adapter). */
    queuePendingBlock: (
      state: DashboardEditorAppState,
      block: DashboardEditorPendingBlock,
    ): DashboardEditorAppState => {
      return applyOrBufferPendingEdit({
        state,
        pendingEdit: {
          pendingId: block.pendingId,
          dashboardId: block.dashboardId,
          edit: {
            kind: "insert",
            item: block.block,
            placement: { edge: "bottom", fallback: false },
          },
        },
      });
    },

    /** Replace the active Puck data after an editor interaction. */
    updateEditorData: (
      state: DashboardEditorAppState,
      payload: UpdateEditorDataPayload,
    ): DashboardEditorAppState => {
      const editorData = isGuardedUpdatePayload(payload)
        ? payload.editorData
        : payload;
      if (
        isGuardedUpdatePayload(payload) &&
        (payload.dashboardId !== state.activeDashboardId ||
          payload.revision !== state.editorRevision)
      ) {
        return state;
      }
      const pendingEdits = state.pendingEdits ?? [];
      const dropped =
        pendingEdits.length > 0 ? buildStaleReceipts(pendingEdits) : undefined;
      const nextReceipts = dropped
        ? { ...dropped, ...(state.editReceipts ?? {}) }
        : state.editReceipts;
      if (areJsonValuesEqual({ left: state.editorData, right: editorData })) {
        return dropped
          ? { ...state, pendingEdits: [], editReceipts: nextReceipts }
          : state;
      }
      return {
        ...state,
        editorData,
        hasUnsavedChanges: true,
        pendingEdits: [],
        editReceipts: nextReceipts,
      };
    },

    /**
     * Mark the current editor data as persisted when the completed save
     * still matches the active dashboard, route epoch, and current draft.
     */
    markSaved: (
      state: DashboardEditorAppState,
      payload?: {
        dashboardId: string;
        epoch: number;
        savedData: AvaPageData;
        seedVersion?: DashboardEditorSeedVersion;
        baseVersion?: DashboardEditorSeedVersion;
      },
    ): DashboardEditorAppState => {
      if (payload) {
        const currentEpoch = state.routeEpoch ?? 0;
        const wrongDashboard = state.activeDashboardId !== payload.dashboardId;
        const wrongEpoch =
          currentEpoch > 0 &&
          payload.epoch > 0 &&
          currentEpoch !== payload.epoch;
        const draftMovedOn = !areJsonValuesEqual({
          left: state.editorData,
          right: payload.savedData,
        });
        const matchesPendingSnapshot = areJsonValuesEqual({
          left: state.pendingSaveData,
          right: payload.savedData,
        });
        if (wrongDashboard || (wrongEpoch && !matchesPendingSnapshot)) {
          return state;
        }
        const seedVersion =
          payload.seedVersion &&
          (!state.seedVersion ||
            areJsonValuesEqual({
              left: state.seedVersion,
              right: payload.baseVersion,
            }))
            ? payload.seedVersion
            : state.seedVersion;
        if (draftMovedOn) {
          return {
            ...state,
            seedVersion,
            pendingSaveData: matchesPendingSnapshot
              ? undefined
              : state.pendingSaveData,
          };
        }
        return {
          ...state,
          seedVersion,
          pendingSaveData: undefined,
          hasUnsavedChanges: false,
          pendingBlocks: [],
          pendingEdits: [],
        };
      }
      return {
        ...state,
        hasUnsavedChanges: false,
        pendingBlocks: [],
        pendingEdits: [],
      };
    },

    /** Keeps a failed save's active or reopened draft available to retry. */
    markSaveFailed: (
      state: DashboardEditorAppState,
      payload: { dashboardId: string; epoch: number; savedData: AvaPageData },
    ): DashboardEditorAppState => {
      if (state.activeDashboardId !== payload.dashboardId) {
        return state;
      }
      const matchesPendingSnapshot = areJsonValuesEqual({
        left: state.pendingSaveData,
        right: payload.savedData,
      });
      if (
        (state.routeEpoch ?? 0) > 0 &&
        payload.epoch > 0 &&
        state.routeEpoch !== payload.epoch &&
        !matchesPendingSnapshot
      ) {
        return state;
      }
      return { ...state, hasUnsavedChanges: true };
    },
  },
});
