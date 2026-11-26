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
  createConsentBaseSlot,
  getConsentSlotMaxInset,
  type ConsentBaseSlotSeed,
  type ConsentContainerBox,
} from "./getConsentSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReferralConsentWithdrawal.schema";

type PermissionAndHistoryContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  metrics: ConsentThemeMetrics;
  timeline: readonly ConsentFramePose[];
};

function _getBoxContainedBounds(
  slot: WrappedTextSlot,
  leftEdge: number,
  box: Readonly<ConsentContainerBox>,
): StockTextRectangle {
  const inset = getConsentSlotMaxInset(slot, box);
  const inner: StockTextRectangle = {
    x: leftEdge + box.stroke + inset,
    y: box.top + box.stroke,
    width: Math.max(0.01, box.width - 2 * (box.stroke + inset)),
    height: Math.max(0.01, box.height - 2 * box.stroke),
  };
  return getIntersectedStockBounds(STOCK_TEXT_CANVAS, inner);
}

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

function _createPermissionSlipSlot(
  seed: Readonly<ConsentBaseSlotSeed>,
  slipTop: number,
  context: Readonly<PermissionAndHistoryContext>,
  index: number,
): WrappedTextSlot {
  const diagnostic = getConsentSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: createConsentNeighbor(
      `permissions.${index}.slip`,
      "sketch.box",
    ),
    motionNeighbor: createConsentNeighbor(
      `permissions.${index}.turn`,
      "motion.entrance.easing",
    ),
  });
  const base = createConsentBaseSlot(seed, context.theme, diagnostic);
  return {
    ...base,
    availableBounds: _getBoxContainedBounds(base, 48, {
      width: 460,
      height: 96,
      radius: context.metrics.slipRadius,
      stroke: CONSENT_UNIT_HALF_STROKE,
      top: slipTop,
    }),
  };
}

/** Declares recipient, purpose, and status slots for every consent slip. */
export function getConsentPermissionSlots(
  context: Readonly<PermissionAndHistoryContext>,
): WrappedTextSlot[] {
  return context.input.permissions.flatMap((permission, index) => {
    const slipTop = 190 + index * 102;
    const statusTexts = _getPermissionStatusTexts(
      context.input,
      index,
      context.timeline,
    );
    const recipient = _createPermissionSlipSlot(
      {
        fieldPath: ["permissions", index, "recipient"],
        text: permission.recipient,
        x: 58,
        y: slipTop + 18,
        width: 440,
        fontSize: 12,
        maxLines: 1,
      },
      slipTop,
      context,
      index,
    );
    const status = _createPermissionSlipSlot(
      {
        fieldPath: ["permissions", index, "status"],
        text: statusTexts[0],
        envelopeTexts: statusTexts.length > 1 ? statusTexts : undefined,
        x: 58,
        y: slipTop + 76,
        width: 440,
        fontSize: 12,
        maxLines: 1,
      },
      slipTop,
      context,
      index,
    );
    const purpose = context.input.showPurpose
      ? [
          _createPermissionSlipSlot(
            {
              fieldPath: ["permissions", index, "purpose"],
              text: permission.purpose,
              x: 58,
              y: slipTop + 49,
              width: 440,
              fontSize: 12,
              maxLines: 1,
            },
            slipTop,
            context,
            index,
          ),
        ]
      : [];
    return [recipient, status, ...purpose];
  });
}

function _createHistoryRecordSlot(
  seed: Readonly<ConsentBaseSlotSeed>,
  recordTop: number,
  context: Readonly<PermissionAndHistoryContext>,
  index: number,
): WrappedTextSlot {
  const diagnostic = getConsentSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: createConsentNeighbor(
      `priorRecords.${index}.box`,
      "sketch.box",
    ),
  });
  const base = createConsentBaseSlot(seed, context.theme, diagnostic);
  return {
    ...base,
    availableBounds: _getBoxContainedBounds(base, 48, {
      width: 864,
      height: 34,
      radius: context.metrics.recordRadius,
      stroke: CONSENT_UNIT_HALF_STROKE,
      top: recordTop,
    }),
  };
}

/** Declares sharing history heading and record slots when present. */
export function getConsentHistorySlots(
  context: Readonly<PermissionAndHistoryContext>,
): WrappedTextSlot[] {
  if (context.input.priorRecords.length === 0) {
    return [];
  }
  const headingDiagnostic = getConsentSlotDiagnostic({
    theme: context.theme,
    boxNeighbor: createConsentNeighbor("priorRecords.0.box", "sketch.box"),
    shapeNeighbor: createConsentNeighbor("consentDesk", "sketch.shape"),
  });
  const headingBase = createConsentBaseSlot(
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
    headingDiagnostic,
  );
  const heading: WrappedTextSlot = {
    ...headingBase,
    availableBounds: getIntersectedStockBounds(STOCK_TEXT_CANVAS, {
      x: 0,
      y: 480,
      width: STOCK_TEXT_CANVAS.width,
      height: Math.max(0.01, 524 - CONSENT_UNIT_HALF_STROKE - 480),
    }),
  };
  const recordSlots = context.input.priorRecords.flatMap((record, index) => {
    const recordTop = 524 + index * 38;
    return [
      _createHistoryRecordSlot(
        {
          fieldPath: ["priorRecords", index, "recipient"],
          text: record.recipient,
          x: 58,
          y: 536 + index * 38,
          width: 410,
          fontSize: 12,
          maxLines: 1,
        },
        recordTop,
        context,
        index,
      ),
      _createHistoryRecordSlot(
        {
          fieldPath: ["priorRecords", index, "dateLabel"],
          text: record.dateLabel,
          x: 490,
          y: 536 + index * 38,
          width: 410,
          fontSize: 12,
          maxLines: 1,
        },
        recordTop,
        context,
        index,
      ),
      _createHistoryRecordSlot(
        {
          fieldPath: ["priorRecords", index, "summary"],
          text: record.summary,
          x: 58,
          y: 552 + index * 38,
          width: 844,
          fontSize: 12,
          maxLines: 1,
        },
        recordTop,
        context,
        index,
      ),
    ];
  });
  return [heading, ...recordSlots];
}
