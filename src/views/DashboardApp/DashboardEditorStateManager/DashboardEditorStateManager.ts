import { createAppStateManager } from "@/lib/utils/state/createAppStateManager/createAppStateManager";
import {
  applyOrBufferPendingEdit,
  areJsonValuesEqual,
  makeStaleReceiptsFromEdits,
  isGuardedUpdatePayload,
  makeDashboardEditReceiptKeyFromIds,
} from "@/views/DashboardApp/DashboardEditorStateManager/dashboardEditorPendingHelpers";
import {
  activateDashboardSeed,
  markDashboardSaved,
  refreshDashboardSeed,
} from "@/views/DashboardApp/DashboardEditorStateManager/dashboardEditorSeedHelpers";
import { compareDashboardSeedVersions } from "@/views/DashboardApp/DashboardEditorStateManager/dashboardSeedVersionHelpers/dashboardSeedVersionHelpers";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { DashboardSaveVersion } from "@/clients/dashboards/saveDashboardIfUnchanged/saveDashboardIfUnchanged";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import type { ActiveDashboardSeed } from "@/views/DashboardApp/DashboardEditorStateManager/dashboardEditorSeedHelpers";

export { makeDashboardEditReceiptKeyFromIds };

/**
 * The persisted row an editor draft started from, used by editor seeds and
 * queued saves. The stored title and document tell a sharing change, which
 * only moves the version, from someone else's edit.
 */
export type DashboardEditorSeedVersion = DashboardSaveVersion &
  Pick<Dashboard.T, "name" | "config">;

/**
 * One visit to the dashboard editor route: the open dashboard's ID, or
 * `undefined` outside the editor, and an `epoch` that increases on every
 * visit. `DashboardEditBridge` tracks it and records it in
 * `DashboardEditorStateManager`, so edits meant for an earlier visit are
 * dropped.
 */
export type EditorRoute = { dashboardId: string | undefined; epoch: number };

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

/**
 * The recorded outcome of one chat edit handled by
 * `DashboardEditorStateManager`. `DashboardEditBridge` reads it to settle the
 * waiting submission and to answer a repeated submission without applying it
 * twice.
 */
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

/**
 * A chat-generated block to append to the end of a dashboard draft through
 * `DashboardEditorStateManager.queuePendingBlock`. `pendingId` keeps a repeated
 * block from being added twice.
 */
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
  pendingRecoveryProvisional?: boolean | undefined;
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

function _setEditorRoute(
  state: DashboardEditorAppState,
  route: EditorRoute,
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
      activeDashboard: ActiveDashboardSeed | undefined,
    ): DashboardEditorAppState => {
      if (state.activeDashboardId === activeDashboard?.dashboardId) {
        const proposedRecoveryIsUnedited =
          state.pendingRecoveryProvisional === true &&
          state.pendingSaveData !== undefined &&
          !activeDashboard?.hasPendingSave &&
          areJsonValuesEqual({
            left: state.editorData,
            right: state.pendingSaveData,
          });
        if (
          activeDashboard?.seedVersion &&
          (!state.hasUnsavedChanges || proposedRecoveryIsUnedited) &&
          (!state.seedVersion ||
            compareDashboardSeedVersions({
              incoming: activeDashboard.seedVersion,
              current: state.seedVersion,
            }) > 0)
        ) {
          return refreshDashboardSeed({ state, activeDashboard });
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
      return activateDashboardSeed({ state, activeDashboard });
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
        const matchesDashboard =
          payload.dashboardId === undefined ||
          pending.dashboardId === payload.dashboardId;
        const sameEpoch =
          payload.epoch === undefined || pending.epoch === payload.epoch;
        if (matchesDashboard && sameEpoch) {
          removed.push(pending);
          return false;
        }
        return true;
      });
      return removed.length === 0
        ? state
        : {
            ...state,
            pendingEdits: nextEdits,
            editReceipts: {
              ...makeStaleReceiptsFromEdits(removed),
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
        pendingEdits.length > 0
          ? makeStaleReceiptsFromEdits(pendingEdits)
          : undefined;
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
    markSaved: markDashboardSaved,

    /** Keeps an explicitly saved recovery draft open after loader refresh. */
    noteExplicitSaveAttempt: (
      state: DashboardEditorAppState,
    ): DashboardEditorAppState => {
      return { ...state, pendingRecoveryProvisional: false };
    },

    /** Keeps a failed save's active or reopened draft available to retry. */
    markSaveFailed: (
      state: DashboardEditorAppState,
      payload: {
        dashboardId: string;
        epoch: number;
        savedData: AvaPageData;
        isConflict?: boolean;
      },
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
      return {
        ...state,
        hasUnsavedChanges: true,
        ...(payload.isConflict && matchesPendingSnapshot
          ? { pendingSaveData: undefined, pendingRecoveryProvisional: false }
          : {}),
      };
    },
  },
});
