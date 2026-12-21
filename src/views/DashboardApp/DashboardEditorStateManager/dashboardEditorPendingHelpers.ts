import {
  applyDashboardEdit,
  type DashboardEdit,
} from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type {
  DashboardEditOutcome,
  DashboardEditReceipt,
  DashboardEditorAppState,
  DashboardEditorPendingEdit,
  UpdateEditorDataPayload,
} from "@/views/DashboardApp/DashboardEditorStateManager/DashboardEditorStateManager";

/** Builds the deterministic key for an edit receipt in `editReceipts`. */
export function makeDashboardEditReceiptKey(options: {
  epoch?: number | undefined;
  pendingId: string;
}): string {
  return `${options.epoch ?? 0}:${options.pendingId}`;
}

/** True when two JSON-like values have equal structure and primitive values. */
export function areJsonValuesEqual(options: {
  left: unknown;
  right: unknown;
}): boolean {
  const { left, right } = options;
  if (Object.is(left, right)) {
    return true;
  }
  if (left === null || right === null || typeof left !== typeof right) {
    return false;
  }
  if (Array.isArray(left) && Array.isArray(right)) {
    return (
      left.length === right.length &&
      left.every((item, index) => {
        return areJsonValuesEqual({ left: item, right: right[index] });
      })
    );
  }
  if (typeof left !== "object" || typeof right !== "object") {
    return false;
  }
  const leftRec = left as Record<string, unknown>;
  const rightRec = right as Record<string, unknown>;
  const keys = Object.keys(leftRec);
  return (
    keys.length === Object.keys(rightRec).length &&
    keys.every((key) => {
      return (
        Object.prototype.hasOwnProperty.call(rightRec, key) &&
        areJsonValuesEqual({ left: leftRec[key], right: rightRec[key] })
      );
    })
  );
}

/** Reads the stable Puck content-item id used to de-duplicate blocks. */
export function getBlockId(
  block: AvaPageData["content"][number],
): string | undefined {
  const id: unknown = (block as { props?: { id?: unknown } }).props?.id;
  return typeof id === "string" ? id : undefined;
}

/** True when `content` already contains a block with the given id. */
export function contentHasBlockId(options: {
  content: AvaPageData["content"] | undefined;
  blockId: string | undefined;
}): boolean {
  if (!options.content || options.blockId === undefined) {
    return false;
  }
  return options.content.some((item) => {
    return getBlockId(item) === options.blockId;
  });
}

/** Computes the delivery outcome for one `applyDashboardEdit` result. */
export function getEditOutcomeFromResult(result: {
  changed: boolean;
  fallback: boolean;
}): DashboardEditOutcome {
  if (!result.changed) {
    return "unchanged";
  }
  return result.fallback ? "fallback" : "applied";
}

/** Folds queued edits in arrival order against `initialData`. */
export function foldPendingEdits(options: {
  dashboardId: string;
  initialData: AvaPageData;
  pendingEdits: readonly DashboardEditorPendingEdit[];
}): {
  data: AvaPageData;
  anyChanged: boolean;
  appliedIds: string[];
  receipts: Record<string, DashboardEditReceipt>;
} {
  const receipts: Record<string, DashboardEditReceipt> = {};
  const appliedIds: string[] = [];
  let data = options.initialData;
  let anyChanged = false;

  options.pendingEdits.forEach((pending) => {
    const result = applyDashboardEdit({ data, edit: pending.edit });
    data = result.data;
    if (result.changed) {
      anyChanged = true;
    }
    const key = makeDashboardEditReceiptKey({
      epoch: pending.epoch,
      pendingId: pending.pendingId,
    });
    receipts[key] = {
      pendingId: pending.pendingId,
      dashboardId: options.dashboardId,
      epoch: pending.epoch,
      outcome: getEditOutcomeFromResult(result),
      blockCountAfter: data.content.length,
    };
    appliedIds.push(pending.pendingId);
  });

  return { data, anyChanged, appliedIds, receipts };
}

/** Type guard for a revision-guarded `updateEditorData` payload. */
export function isGuardedUpdatePayload(
  payload: UpdateEditorDataPayload,
): payload is {
  readonly dashboardId: string;
  readonly revision: number;
  readonly editorData: AvaPageData;
} {
  return (
    typeof payload === "object" &&
    payload !== null &&
    "editorData" in payload &&
    "revision" in payload
  );
}

type ApplyImmediatePendingEditOptions = {
  editorData: AvaPageData;
  edit: DashboardEdit;
  pendingId: string;
  dashboardId: string;
  epoch?: number | undefined;
};

/** Applies one immediate edit and returns the updated state slice. */
export function applyImmediatePendingEdit(
  options: ApplyImmediatePendingEditOptions,
): {
  data: AvaPageData;
  changed: boolean;
  receiptKey: string;
  receipt: DashboardEditReceipt;
} {
  const result = applyDashboardEdit({
    data: options.editorData,
    edit: options.edit,
  });
  const receiptKey = makeDashboardEditReceiptKey({
    epoch: options.epoch,
    pendingId: options.pendingId,
  });
  return {
    data: result.data,
    changed: result.changed,
    receiptKey,
    receipt: {
      pendingId: options.pendingId,
      dashboardId: options.dashboardId,
      epoch: options.epoch,
      outcome: getEditOutcomeFromResult(result),
      blockCountAfter: result.data.content.length,
    },
  };
}

/** Builds `"stale"` receipts for any buffered edits dropped or canceled. */
export function buildStaleReceipts(
  edits: ReadonlyArray<{
    epoch?: number;
    dashboardId?: string;
    pendingId: string;
  }>,
): Record<string, DashboardEditReceipt> {
  return Object.fromEntries(
    edits.map((pending) => {
      const key = makeDashboardEditReceiptKey({
        epoch: pending.epoch,
        pendingId: pending.pendingId,
      });
      return [
        key,
        {
          pendingId: pending.pendingId,
          dashboardId: pending.dashboardId ?? "",
          epoch: pending.epoch,
          outcome: "stale" as const,
        },
      ];
    }),
  );
}

/** Finds any recorded receipt matching `pendingId` across epochs. */
export function findExistingReceiptForPendingId(options: {
  editReceipts: Readonly<Record<string, DashboardEditReceipt>> | undefined;
  pendingId: string;
}): DashboardEditReceipt | undefined {
  return Object.values(options.editReceipts ?? {}).find((receipt) => {
    return receipt.pendingId === options.pendingId;
  });
}

function _withReceipt(options: {
  state: DashboardEditorAppState;
  receiptKey: string;
  receipt: DashboardEditReceipt;
}): DashboardEditorAppState {
  return {
    ...options.state,
    editReceipts: {
      ...(options.state.editReceipts ?? {}),
      [options.receiptKey]: options.receipt,
    },
  };
}

function _applyImmediateEdit(options: {
  state: DashboardEditorAppState;
  pendingEdit: DashboardEditorPendingEdit;
}): DashboardEditorAppState {
  const { state, pendingEdit } = options;
  const applied = applyImmediatePendingEdit({
    editorData: state.editorData!,
    edit: pendingEdit.edit,
    pendingId: pendingEdit.pendingId,
    dashboardId: pendingEdit.dashboardId ?? state.activeDashboardId ?? "",
    epoch: pendingEdit.epoch,
  });
  return {
    ..._withReceipt({
      state,
      receiptKey: applied.receiptKey,
      receipt: applied.receipt,
    }),
    editorData: applied.data,
    hasUnsavedChanges: state.hasUnsavedChanges || applied.changed,
    editorRevision: applied.changed
      ? state.editorRevision + 1
      : state.editorRevision,
    appendedBlockIds: [...state.appendedBlockIds, pendingEdit.pendingId],
  };
}

function _terminalReceiptForDuplicateOrStale(options: {
  state: DashboardEditorAppState;
  pendingEdit: DashboardEditorPendingEdit;
  receiptKey: string;
}): DashboardEditorAppState | undefined {
  const { state, pendingEdit, receiptKey } = options;
  const currentEpoch = state.routeEpoch ?? 0;
  const isStaleEpoch =
    pendingEdit.epoch !== undefined &&
    currentEpoch > 0 &&
    pendingEdit.epoch !== currentEpoch;
  if (isStaleEpoch) {
    return _withReceipt({
      state,
      receiptKey,
      receipt: {
        pendingId: pendingEdit.pendingId,
        dashboardId: pendingEdit.dashboardId ?? "",
        epoch: pendingEdit.epoch,
        outcome: "stale",
      },
    });
  }
  if (!state.appendedBlockIds.includes(pendingEdit.pendingId)) {
    return undefined;
  }
  const prior = findExistingReceiptForPendingId({
    editReceipts: state.editReceipts,
    pendingId: pendingEdit.pendingId,
  });
  return _withReceipt({
    state,
    receiptKey,
    receipt: prior ?? {
      pendingId: pendingEdit.pendingId,
      dashboardId: pendingEdit.dashboardId ?? "",
      epoch: pendingEdit.epoch,
      outcome: "unchanged",
    },
  });
}

/** Applies, buffers, or records a terminal receipt for one pending edit. */
export function applyOrBufferPendingEdit(options: {
  state: DashboardEditorAppState;
  pendingEdit: DashboardEditorPendingEdit;
}): DashboardEditorAppState {
  const { state, pendingEdit } = options;
  const receiptKey = makeDashboardEditReceiptKey({
    epoch: pendingEdit.epoch,
    pendingId: pendingEdit.pendingId,
  });
  const terminal = _terminalReceiptForDuplicateOrStale({
    state,
    pendingEdit,
    receiptKey,
  });
  if (terminal) {
    return terminal;
  }
  const pendingEdits = state.pendingEdits ?? [];
  const existingIndex = pendingEdits.findIndex((p) => {
    return p.pendingId === pendingEdit.pendingId;
  });
  if (existingIndex >= 0) {
    const existing = pendingEdits[existingIndex]!;
    if (existing.epoch === undefined && pendingEdit.epoch !== undefined) {
      const upgraded = pendingEdits.map((entry, idx) => {
        return idx === existingIndex
          ? {
              ...entry,
              epoch: pendingEdit.epoch,
              dashboardId: entry.dashboardId ?? pendingEdit.dashboardId,
            }
          : entry;
      });
      return { ...state, pendingEdits: upgraded };
    }
    return state;
  }
  const targetsActive =
    pendingEdit.dashboardId === undefined ||
    pendingEdit.dashboardId === state.activeDashboardId;
  return !state.editorData || !targetsActive
    ? { ...state, pendingEdits: [...pendingEdits, pendingEdit] }
    : _applyImmediateEdit({ state, pendingEdit });
}
