import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  CONSENT_UNIT_HALF_STROKE,
  createConsentNeighbor,
  getConsentSlotDiagnostic,
  type ConsentFramePose,
  type ConsentThemeMetrics,
} from "../ReferralConsentWithdrawalTextGeometry";
import {
  clearConsentObstacleBands,
  doesConsentCategoryContribute,
  doesConsentMotionStrictlyTighten,
  type ConsentObstacle,
} from "./clearConsentObstacleBands";
import {
  createConsentBaseSlot,
  finalizeConsentSlot,
  getConsentBoxInnerRect,
  getConsentSlotLineBands,
  isBlankConsentSlot,
} from "./getConsentSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockSlotLineBox } from "../../../primitives/getStockSlotLineBounds";
import type { Input } from "../ReferralConsentWithdrawal.schema";

/** Shared context for Referral Consent Withdrawal slip and history slots. */
export type PermissionAndHistoryContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  metrics: ConsentThemeMetrics;
  timeline: readonly ConsentFramePose[];
};

function _getPermissionStatusTexts(
  input: Readonly<Input>,
  index: number,
  timeline: readonly ConsentFramePose[],
): string[] {
  const seen = timeline.map((pose) => {
    return pose.permissionTurns[index] > 0.5
      ? input.labels.withdrawn
      : input.labels.permitted;
  });
  return [...new Set(seen)];
}

function _createPermissionBaseSlotsForIndex(
  index: number,
  context: Readonly<PermissionAndHistoryContext>,
): WrappedTextSlot[] {
  const permission = context.input.permissions[index];
  const slipTop = 190 + index * 102;
  const statusTexts = _getPermissionStatusTexts(
    context.input,
    index,
    context.timeline,
  );
  const seeds = [
    {
      fieldPath: ["permissions", index, "recipient"],
      text: permission.recipient,
      y: slipTop + 18,
    },
    {
      fieldPath: ["permissions", index, "status"],
      text: statusTexts[0],
      envelopeTexts: statusTexts.length > 1 ? statusTexts : undefined,
      y: slipTop + 76,
    },
    ...(context.input.showPurpose
      ? [
          {
            fieldPath: ["permissions", index, "purpose"],
            text: permission.purpose,
            y: slipTop + 49,
          },
        ]
      : []),
  ];
  return seeds.map((seed) => {
    return createConsentBaseSlot(
      { ...seed, x: 58, width: 440, fontSize: 12, maxLines: 1 },
      context.theme,
    );
  });
}

function _createRecordBaseSlotsForIndex(
  index: number,
  context: Readonly<PermissionAndHistoryContext>,
): WrappedTextSlot[] {
  const record = context.input.priorRecords[index];
  const rowY = 536 + index * 38;
  const seeds = [
    {
      fieldPath: ["priorRecords", index, "recipient"],
      text: record.recipient,
      x: 58,
      y: rowY,
      width: 410,
    },
    {
      fieldPath: ["priorRecords", index, "dateLabel"],
      text: record.dateLabel,
      x: 490,
      y: rowY,
      width: 410,
    },
    {
      fieldPath: ["priorRecords", index, "summary"],
      text: record.summary,
      x: 58,
      y: 552 + index * 38,
      width: 844,
    },
  ];
  return seeds.map((seed) => {
    return createConsentBaseSlot(
      { ...seed, fontSize: 12, maxLines: 1 },
      context.theme,
    );
  });
}

/** Declares un-cleared base slots for all permission slips. */
export function getConsentPermissionBaseSlots(
  context: Readonly<PermissionAndHistoryContext>,
): WrappedTextSlot[] {
  return context.input.permissions.flatMap((_permission, index) => {
    return _createPermissionBaseSlotsForIndex(index, context);
  });
}

/** Declares un-cleared base slots for sharing history heading and records. */
export function getConsentHistoryBaseSlots(
  context: Readonly<PermissionAndHistoryContext>,
): WrappedTextSlot[] {
  if (context.input.priorRecords.length === 0) {
    return [];
  }
  const heading = createConsentBaseSlot(
    {
      fieldPath: ["labels", "history"],
      text: context.input.labels.history,
      x: 48,
      y: 518,
      width: 864,
      fontSize: 14,
      maxLines: 1,
    },
    context.theme,
  );
  const records = context.input.priorRecords.flatMap((_record, index) => {
    return _createRecordBaseSlotsForIndex(index, context);
  });
  return [heading, ...records];
}

type PermissionDiagnosticInput = Readonly<{
  index: number;
  baseRect: StockTextRectangle;
  allRect: StockTextRectangle;
  inner: StockTextRectangle;
  bands: readonly StockSlotLineBox[];
  obstacles: readonly ConsentObstacle[];
  context: PermissionAndHistoryContext;
}>;

function _clearPermissionSubset(
  input: PermissionDiagnosticInput,
  predicate: (obstacle: ConsentObstacle) => boolean,
  intersectInner: boolean,
): StockTextRectangle {
  const cleared = clearConsentObstacleBands(
    input.bands,
    input.baseRect,
    input.obstacles.filter(predicate),
  );
  return intersectInner
    ? getIntersectedStockBounds(cleared, input.inner)
    : cleared;
}

function _getPermissionDiagnostic(
  input: PermissionDiagnosticInput,
): ReturnType<typeof getConsentSlotDiagnostic> {
  const { index, baseRect, allRect, context } = input;
  const boxRect = _clearPermissionSubset(
    input,
    (item) => {
      return item.kind === "box";
    },
    true,
  );
  const shapeRect = _clearPermissionSubset(
    input,
    (item) => {
      return item.kind === "shape";
    },
    false,
  );
  const withoutMotion = _clearPermissionSubset(
    input,
    (item) => {
      return item.motions.length === 0;
    },
    true,
  );
  const hasMotion =
    context.input.permissions[index].withdrawn ||
    doesConsentMotionStrictlyTighten(withoutMotion, allRect);
  return getConsentSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: doesConsentCategoryContribute(baseRect, allRect, boxRect)
      ? createConsentNeighbor(`permissions.${index}.slip`, "sketch.box")
      : undefined,
    shapeNeighbor: doesConsentCategoryContribute(baseRect, allRect, shapeRect)
      ? createConsentNeighbor(`permissions.${index}.foreground`, "sketch.shape")
      : undefined,
    motionKinds: hasMotion ? ["entrance"] : [],
    motionNeighbor: hasMotion
      ? createConsentNeighbor(
          `permissions.${index}.turn`,
          "motion.entrance.easing",
        )
      : undefined,
  });
}

/** Clears one permission slip slot post-clearance with differential checks. */
export function clearConsentPermissionSlot(
  slot: Readonly<WrappedTextSlot>,
  index: number,
  foregroundObstacles: readonly ConsentObstacle[],
  context: Readonly<PermissionAndHistoryContext>,
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (isBlankConsentSlot(slot)) {
    return finalizeConsentSlot(slot, baseRect);
  }
  const inner = getConsentBoxInnerRect(slot, 48, {
    width: 460,
    height: 96,
    radius: context.metrics.slipRadius,
    stroke: CONSENT_UNIT_HALF_STROKE,
    top: 190 + index * 102,
  });
  const bands = getConsentSlotLineBands(slot);
  const allRect = getIntersectedStockBounds(
    clearConsentObstacleBands(bands, baseRect, foregroundObstacles),
    inner,
  );
  const diagnostic = _getPermissionDiagnostic({
    index,
    baseRect,
    allRect,
    inner,
    bands,
    obstacles: foregroundObstacles,
    context,
  });
  return finalizeConsentSlot(slot, allRect, diagnostic);
}

/** Clears one prior-record slot post-clearance inside its rounded box. */
export function clearConsentHistoryRecordSlot(
  slot: Readonly<WrappedTextSlot>,
  index: number,
  context: Readonly<PermissionAndHistoryContext>,
): WrappedTextSlot {
  const baseRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  if (isBlankConsentSlot(slot)) {
    return finalizeConsentSlot(slot, baseRect);
  }
  const inner = getConsentBoxInnerRect(slot, 48, {
    width: 864,
    height: 34,
    radius: context.metrics.recordRadius,
    stroke: CONSENT_UNIT_HALF_STROKE,
    top: 524 + index * 38,
  });
  const allRect = getIntersectedStockBounds(baseRect, inner);
  const diagnostic = getConsentSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: doesConsentCategoryContribute(baseRect, allRect, allRect)
      ? createConsentNeighbor(`priorRecords.${index}.box`, "sketch.box")
      : undefined,
  });
  return finalizeConsentSlot(slot, allRect, diagnostic);
}
