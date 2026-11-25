import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockLabelSlot } from "../../../primitives/stockTextSlots";
import {
  HANDOVER_ITEM,
  HANDOVER_UNIT_HALF_STROKE,
  createHandoverNeighbor,
  getHandoverNativeSecondaryRole,
  getHandoverSlotBands,
  getHandoverSlotDiagnostic,
  type HandoverFramePose,
  type HandoverThemeMetrics,
} from "../RecipientConfirmedHandoverTextGeometry";
import { getHandoverReceiptTickObstacles } from "./getHandoverObstacleBoxes";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../RecipientConfirmedHandover.schema";

/** Shared theme, timeline, and metric state for handover slot builders. */
export type HandoverBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly HandoverFramePose[];
  metrics: HandoverThemeMetrics;
};

function _finalizeReceiptSlot<Slot extends TextSlot>(
  context: Readonly<HandoverBuildContext>,
  baseSlot: Slot,
  obstacles: readonly StockObstacleBox[],
  motionKinds: ReadonlyArray<"travel" | "reveal">,
): Slot {
  const { input, theme, metrics } = context;
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: 226,
    height: 467,
    radius: metrics.receiptRadius,
    stroke: HANDOVER_UNIT_HALF_STROKE,
    top: 90,
  });
  const motionField = motionKinds.includes("travel")
    ? "motion.travel.easing"
    : "motion.reveal.easing";
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getHandoverSlotBands(baseSlot),
      initial: {
        left: 704 + HANDOVER_UNIT_HALF_STROKE + inset,
        top: 90 + HANDOVER_UNIT_HALF_STROKE,
        right: 930 - HANDOVER_UNIT_HALF_STROKE - inset,
        bottom: 557 - HANDOVER_UNIT_HALF_STROKE,
      },
      obstacles,
    }),
    ...getHandoverSlotDiagnostic({
      theme,
      boxNeighbor: createHandoverNeighbor("receipt.card", "sketch.box"),
      shapeNeighbor:
        input.acknowledgementMark === "tick"
          ? createHandoverNeighbor("receipt.tick", "sketch.shape")
          : undefined,
      motionKinds,
      motionNeighbor: createHandoverNeighbor("receipt.motion", motionField),
    }),
  };
}

function _getReceiptCountValues(
  timeline: readonly HandoverFramePose[],
  index: number,
): string[] {
  const values = timeline.reduce<number[]>((distinct, pose) => {
    const count = pose.receivedCounts[index];
    if (!distinct.includes(count)) {
      distinct.push(count);
    }
    return distinct;
  }, []);
  return values.map(String);
}

function _buildReceivedSlot(
  context: Readonly<HandoverBuildContext>,
  index: number,
): SingleLineTextSlot {
  const secondaryRole = getHandoverNativeSecondaryRole(context.theme);
  const countStates = _getReceiptCountValues(context.timeline, index);
  const settledText = countStates.at(-1) ?? "0";
  const envelopeTexts = countStates.filter((value) => {
    return value !== settledText;
  });
  return {
    item: HANDOVER_ITEM,
    slotId: `receipt.rows.${index}.received`,
    fieldPath: ["contents", index, "selectedUnits"],
    tokenPath: "text.graphic.secondary",
    text: settledText,
    ...(envelopeTexts.length > 0 ? { envelopeTexts } : {}),
    role: secondaryRole,
    fontSize: secondaryRole.fontSize,
    x: 908,
    y: 224 + index * 80,
    width: 225,
    anchor: "end",
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
  };
}

function _getReceiptRowSlots(
  context: Readonly<HandoverBuildContext>,
  tickObstacles: readonly StockObstacleBox[],
): TextSlot[] {
  const { input, theme } = context;
  return input.contents.flatMap((content, index) => {
    const labelBase: WrappedTextSlot = {
      ...getStockLabelSlot(
        theme,
        HANDOVER_ITEM,
        ["contents", index, "label"],
        content.label,
        718,
        180 + index * 80,
        190,
        12,
        3,
      ),
      slotId: `receipt.rows.${index}.label`,
    };
    return [
      _finalizeReceiptSlot(context, labelBase, tickObstacles, ["reveal"]),
      _finalizeReceiptSlot(
        context,
        _buildReceivedSlot(context, index),
        tickObstacles,
        ["travel", "reveal"],
      ),
    ];
  });
}

function _getAcknowledgementSlots(
  context: Readonly<HandoverBuildContext>,
  tickObstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const { input, theme } = context;
  const ackSlot = _finalizeReceiptSlot(
    context,
    getStockLabelSlot(
      theme,
      HANDOVER_ITEM,
      ["receiptLabels", "acknowledgement"],
      input.receiptLabels.acknowledgement,
      718,
      510,
      188,
      12,
      3,
    ),
    tickObstacles,
    ["reveal"],
  );
  if (input.acknowledgementMark !== "initials") {
    return [ackSlot];
  }
  const initialsSlot = _finalizeReceiptSlot(
    context,
    getStockLabelSlot(
      theme,
      HANDOVER_ITEM,
      ["initialsText"],
      input.initialsText,
      860,
      552,
      60,
      14,
      1,
    ),
    tickObstacles,
    ["reveal"],
  );
  return [ackSlot, initialsSlot];
}

/** Declares heading, row, live count, and acknowledgement receipt slots. */
export function getHandoverReceiptSlots(
  context: Readonly<HandoverBuildContext>,
): TextSlot[] {
  const { input, theme, timeline, metrics } = context;
  const tickObstacles = getHandoverReceiptTickObstacles(
    input,
    timeline,
    metrics,
  );
  const headingSlot = _finalizeReceiptSlot(
    context,
    getStockLabelSlot(
      theme,
      HANDOVER_ITEM,
      ["receiptLabels", "heading"],
      input.receiptLabels.heading,
      718,
      111,
      195,
      12,
      3,
    ),
    tickObstacles,
    ["reveal"],
  );
  return [
    headingSlot,
    ..._getReceiptRowSlots(context, tickObstacles),
    ..._getAcknowledgementSlots(context, tickObstacles),
  ];
}
