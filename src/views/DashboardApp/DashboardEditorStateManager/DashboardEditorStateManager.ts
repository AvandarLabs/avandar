import { propEq } from "@avandar/utils";
import { createAppStateManager } from "@/lib/utils/state/createAppStateManager/createAppStateManager";
import {
  applyImmediatePendingEdit,
  areJsonValuesEqual,
  contentHasBlockId,
  foldPendingEdits,
  getBlockId,
  isGuardedUpdatePayload,
  makeDashboardEditReceiptKey,
  mergePendingBlocks,
} from "@/views/DashboardApp/DashboardEditorStateManager/dashboardEditorPendingHelpers";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { DashboardEdit } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";

export { makeDashboardEditReceiptKey };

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
};

/** Payload accepted by `updateEditorData`, with optional stale-echo guard. */
export type UpdateEditorDataPayload =
  | AvaPageData
  | {
      readonly dashboardId: string;
      readonly revision: number;
      readonly editorData: AvaPageData;
    };

/** Public type for dashboard editor pending block. */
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
  pendingBlocks: readonly DashboardEditorPendingBlock[];
  pendingEdits?: readonly DashboardEditorPendingEdit[];
  editReceipts?: Readonly<Record<string, DashboardEditReceipt>>;
  routeDashboardId?: string | undefined;
  routeEpoch?: number;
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
  activeDashboard: { dashboardId: string; editorData: AvaPageData };
}): DashboardEditorAppState {
  const { state, activeDashboard } = options;
  const pendingBlocks = state.pendingBlocks.filter((pending) => {
    return (
      pending.dashboardId === undefined ||
      pending.dashboardId === activeDashboard.dashboardId
    );
  });
  const pendingEdits = _filterPendingEditsForDashboard({
    pendingEdits: state.pendingEdits ?? [],
    dashboardId: activeDashboard.dashboardId,
    currentEpoch: state.routeEpoch ?? 0,
  });
  const merged = mergePendingBlocks({
    content: activeDashboard.editorData.content ?? [],
    pendingBlocks,
  });
  const folded = foldPendingEdits({
    dashboardId: activeDashboard.dashboardId,
    initialData: { ...activeDashboard.editorData, content: merged.content },
    pendingEdits,
  });
  return {
    ...state,
    activeDashboardId: activeDashboard.dashboardId,
    editorData: folded.data,
    hasUnsavedChanges: merged.appliedPendingIds.length > 0 || folded.anyChanged,
    editorRevision: state.editorRevision + 1,
    appendedBlockIds: [...merged.appliedPendingIds, ...folded.appliedIds],
    pendingBlocks,
    pendingEdits,
    editReceipts: { ...(state.editReceipts ?? {}), ...folded.receipts },
  };
}

function _applyOrBufferEdit(options: {
  state: DashboardEditorAppState;
  pendingEdit: DashboardEditorPendingEdit;
}): DashboardEditorAppState {
  const { state, pendingEdit } = options;
  const currentEpoch = state.routeEpoch ?? 0;
  const isStaleEpoch =
    pendingEdit.epoch !== undefined &&
    currentEpoch > 0 &&
    pendingEdit.epoch !== currentEpoch;
  const pendingEdits = state.pendingEdits ?? [];
  const isDuplicate =
    state.appendedBlockIds.includes(pendingEdit.pendingId) ||
    pendingEdits.some(propEq("pendingId", pendingEdit.pendingId));
  if (isStaleEpoch || isDuplicate) {
    return state;
  }
  const targetsActive =
    pendingEdit.dashboardId === undefined ||
    pendingEdit.dashboardId === state.activeDashboardId;
  if (!state.editorData || !targetsActive) {
    return { ...state, pendingEdits: [...pendingEdits, pendingEdit] };
  }
  const applied = applyImmediatePendingEdit({
    editorData: state.editorData,
    edit: pendingEdit.edit,
    pendingId: pendingEdit.pendingId,
    dashboardId: pendingEdit.dashboardId ?? state.activeDashboardId ?? "",
    epoch: pendingEdit.epoch,
  });
  return {
    ...state,
    editorData: applied.data,
    hasUnsavedChanges: state.hasUnsavedChanges || applied.changed,
    editorRevision: applied.changed
      ? state.editorRevision + 1
      : state.editorRevision,
    appendedBlockIds: [...state.appendedBlockIds, pendingEdit.pendingId],
    editReceipts: {
      ...(state.editReceipts ?? {}),
      [applied.receiptKey]: applied.receipt,
    },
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
    setEditorRoute: (
      state: DashboardEditorAppState,
      route: { dashboardId: string | undefined; epoch: number },
    ): DashboardEditorAppState => {
      if (
        state.routeDashboardId === route.dashboardId &&
        (state.routeEpoch ?? 0) === route.epoch
      ) {
        return state;
      }
      return {
        ...state,
        routeDashboardId: route.dashboardId,
        routeEpoch: route.epoch,
        activeDashboardId: undefined,
        editorData: undefined,
        hasUnsavedChanges: false,
        appendedBlockIds: [],
        pendingBlocks: [],
        pendingEdits: [],
        editReceipts: {},
      };
    },

    /** Register the dashboard whose editor is currently visible. */
    setActiveDashboard: (
      state: DashboardEditorAppState,
      activeDashboard:
        | { dashboardId: string; editorData: AvaPageData }
        | undefined,
    ): DashboardEditorAppState => {
      if (state.activeDashboardId === activeDashboard?.dashboardId) {
        return state;
      }
      if (!activeDashboard) {
        return {
          ...state,
          activeDashboardId: undefined,
          editorData: undefined,
          hasUnsavedChanges: false,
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
      return _applyOrBufferEdit({ state, pendingEdit });
    },

    /** Append a generated block (bottom-insert adapter). */
    queuePendingBlock: (
      state: DashboardEditorAppState,
      block: DashboardEditorPendingBlock,
    ): DashboardEditorAppState => {
      const alreadyAppended = state.appendedBlockIds.includes(block.pendingId);
      const alreadyBuffered = state.pendingBlocks.some(
        propEq("pendingId", block.pendingId),
      );
      if (alreadyAppended || alreadyBuffered) {
        return state;
      }
      const targetsActive =
        block.dashboardId === undefined ||
        block.dashboardId === state.activeDashboardId;
      if (state.editorData && targetsActive) {
        return {
          ...state,
          editorData: {
            ...state.editorData,
            content: [...(state.editorData.content ?? []), block.block],
          },
          hasUnsavedChanges: true,
          editorRevision: state.editorRevision + 1,
          appendedBlockIds: [...state.appendedBlockIds, block.pendingId],
        };
      }
      return { ...state, pendingBlocks: [...state.pendingBlocks, block] };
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
      const remainingPending = state.pendingBlocks.filter((pending) => {
        return !contentHasBlockId({
          content: editorData.content,
          blockId: getBlockId(pending.block),
        });
      });
      const unchangedQueues =
        remainingPending.length === state.pendingBlocks.length &&
        (state.pendingEdits ?? []).length === 0;
      if (areJsonValuesEqual({ left: state.editorData, right: editorData })) {
        return unchangedQueues
          ? state
          : { ...state, pendingBlocks: remainingPending, pendingEdits: [] };
      }
      return {
        ...state,
        editorData,
        hasUnsavedChanges: true,
        pendingBlocks: remainingPending,
        pendingEdits: [],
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
        if (wrongDashboard || wrongEpoch || draftMovedOn) {
          return state;
        }
      }
      return {
        ...state,
        hasUnsavedChanges: false,
        pendingBlocks: [],
        pendingEdits: [],
      };
    },
  },
});
