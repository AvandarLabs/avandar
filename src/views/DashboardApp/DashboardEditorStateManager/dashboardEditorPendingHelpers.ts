import { makeObject, propEq } from "@avandar/utils";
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
export function makeDashboardEditReceiptKeyFromIds(
  options: Readonly<{
    epoch?: number | undefined;
    pendingId: string;
  }>,
): string {
  return `${options.epoch ?? 0}:${options.pendingId}`;
}

/** True when two JSON-like values have equal structure and primitive values. */
export function areJsonValuesEqual(
  options: Readonly<{
    left: unknown;
    right: unknown;
  }>,
): boolean {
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
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const keys = Object.keys(leftRecord);
  return (
    keys.length === Object.keys(rightRecord).length &&
    keys.every((key) => {
      return (
        Object.prototype.hasOwnProperty.call(rightRecord, key) &&
        areJsonValuesEqual({ left: leftRecord[key], right: rightRecord[key] })
      );
    })
  );
}

/** Reads the stable Puck content-item id used to de-duplicate blocks. */
export function getBlockId(
  block: AvaPageData["content"][number],
): string | undefined {
  const id = block.props?.id;
  return typeof id === "string" ? id : undefined;
}

/** True when `content` already contains a block with the given id. */
export function contentHasBlockId(
  options: Readonly<{
    content: AvaPageData["content"] | undefined;
    blockId: string | undefined;
  }>,
): boolean {
  return (
    !!options.content &&
    options.blockId !== undefined &&
    options.content.some((item) => {
      return getBlockId(item) === options.blockId;
    })
  );
}

/** Computes the delivery outcome for one `applyDashboardEdit` result. */
export function getEditOutcomeFromResult(
  result: Readonly<{
    changed: boolean;
    fallback: boolean;
  }>,
): DashboardEditOutcome {
  return !result.changed
    ? "unchanged"
    : result.fallback
      ? "fallback"
      : "applied";
}

/** Folds queued edits in arrival order against `initialData`. */
export function foldPendingEdits(
  options: Readonly<{
    dashboardId: string;
    initialData: AvaPageData;
    pendingEdits: readonly DashboardEditorPendingEdit[];
  }>,
): {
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
    const key = makeDashboardEditReceiptKeyFromIds({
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
): payload is Extract<UpdateEditorDataPayload, { editorData: AvaPageData }> {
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

/**
 * Applies one chat edit to the draft of an editor that is already open. Returns
 * the resulting draft, whether it changed, and the receipt to record with its
 * key. Used by `applyOrBufferPendingEdit`.
 */
export function applyImmediatePendingEdit(
  options: Readonly<ApplyImmediatePendingEditOptions>,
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
  const receiptKey = makeDashboardEditReceiptKeyFromIds({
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
export function makeStaleReceiptsFromEdits(
  edits: ReadonlyArray<Omit<DashboardEditorPendingEdit, "edit">>,
): Record<string, DashboardEditReceipt> {
  return makeObject(edits, {
    keyFn: makeDashboardEditReceiptKeyFromIds,
    valueFn: (pending) => {
      return {
        pendingId: pending.pendingId,
        dashboardId: pending.dashboardId ?? "",
        epoch: pending.epoch,
        outcome: "stale" as const,
      };
    },
  });
}

/** Finds any recorded receipt matching `pendingId` across epochs. */
export function findExistingReceiptForPendingId(
  options: Readonly<{
    editReceipts: Readonly<Record<string, DashboardEditReceipt>> | undefined;
    pendingId: string;
  }>,
): DashboardEditReceipt | undefined {
  return Object.values(options.editReceipts ?? {}).find(
    propEq("pendingId", options.pendingId),
  );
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
export function applyOrBufferPendingEdit(
  options: Readonly<{
    state: DashboardEditorAppState;
    pendingEdit: DashboardEditorPendingEdit;
  }>,
): DashboardEditorAppState {
  const { state, pendingEdit } = options;
  const receiptKey = makeDashboardEditReceiptKeyFromIds(pendingEdit);
  const terminal = _terminalReceiptForDuplicateOrStale({
    state,
    pendingEdit,
    receiptKey,
  });
  if (terminal) {
    return terminal;
  }
  const pendingEdits = state.pendingEdits ?? [];
  const existingIndex = pendingEdits.findIndex(
    propEq("pendingId", pendingEdit.pendingId),
  );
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
