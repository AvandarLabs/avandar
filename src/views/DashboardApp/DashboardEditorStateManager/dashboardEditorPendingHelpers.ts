import {
  applyDashboardEdit,
  type DashboardEdit,
} from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type {
  DashboardEditOutcome,
  DashboardEditReceipt,
  DashboardEditorPendingBlock,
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

/** Appends pending blocks onto `content`, skipping duplicate stable IDs. */
export function mergePendingBlocks(options: {
  content: AvaPageData["content"];
  pendingBlocks: readonly DashboardEditorPendingBlock[];
}): {
  content: AvaPageData["content"];
  appliedPendingIds: string[];
} {
  const content = [...options.content];
  options.pendingBlocks.forEach((pending) => {
    if (!contentHasBlockId({ content, blockId: getBlockId(pending.block) })) {
      content.push(pending.block);
    }
  });
  return {
    content,
    appliedPendingIds: options.pendingBlocks.map((pending) => {
      return pending.pendingId;
    }),
  };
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
    },
  };
}
