import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockRawSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  HANDOVER_ITEM,
  createHandoverNeighbor,
  getHandoverSlotBands,
  getHandoverSlotDiagnostic,
  getHandoverThemeMetrics,
} from "../RecipientConfirmedHandoverTextGeometry";
import { getHandoverClearanceRelations } from "./getHandoverClearanceRelations";
import { getHandoverOutsideObstaclesForPose } from "./getHandoverObstacleBoxes";
import {
  getHandoverReceiptSlots,
  type HandoverBuildContext,
} from "./getHandoverReceiptSlots";
import { getHandoverTimelineFromTheme } from "./getHandoverTimelineFromTheme";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../RecipientConfirmedHandover.schema";

type LabelSpec = Readonly<{
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
}>;

function _finalizeOutsideSlot<Slot extends TextSlot>(
  context: Readonly<HandoverBuildContext>,
  baseSlot: Slot,
  obstacles: readonly StockObstacleBox[],
): Slot {
  const { theme } = context;
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getHandoverSlotBands(baseSlot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getHandoverSlotDiagnostic({
      theme,
      boxNeighbor: createHandoverNeighbor("handover.furniture", "sketch.box"),
      shapeNeighbor: createHandoverNeighbor("handover.shapes", "sketch.shape"),
      motionKinds: ["travel", "entrance"],
      motionNeighbor: createHandoverNeighbor(
        "handover.motion",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getHeaderSpecs(input: Readonly<Input>): LabelSpec[] {
  return [
    {
      fieldPath: ["scenarioCaption"],
      text: input.scenarioCaption,
      x: 40,
      y: 30,
      width: 880,
      fontSize: 16,
      maxLines: 2,
    },
    {
      fieldPath: ["participantLabels", "deliveryTeam"],
      text: input.participantLabels.deliveryTeam,
      x: 40,
      y: 76,
      width: 290,
      fontSize: 14,
      maxLines: 3,
    },
    {
      fieldPath: ["participantLabels", "recipient"],
      text: input.participantLabels.recipient,
      x: 430,
      y: 76,
      width: 260,
      fontSize: 14,
      maxLines: 3,
    },
    {
      fieldPath: ["receiptLabels", "offered"],
      text: input.receiptLabels.offered,
      x: 40,
      y: 130,
      width: 290,
      fontSize: 12,
      maxLines: 3,
    },
  ];
}

function _getFooterSpecs(input: Readonly<Input>): LabelSpec[] {
  return [
    {
      fieldPath: ["receiptLabels", "selected"],
      text: input.receiptLabels.selected,
      x: 500,
      y: 130,
      width: 190,
      fontSize: 12,
      maxLines: 3,
    },
    {
      fieldPath: ["receiptLabels", "retained"],
      text: input.receiptLabels.retained,
      x: 40,
      y: 508,
      width: 300,
      fontSize: 12,
      maxLines: 3,
    },
    {
      fieldPath: ["receiptLabels", "teamCopy"],
      text: input.receiptLabels.teamCopy,
      x: 40,
      y: 563,
      width: 300,
      fontSize: 12,
      maxLines: 3,
    },
    {
      fieldPath: ["receiptLabels", "recipientCopy"],
      text: input.receiptLabels.recipientCopy,
      x: 510,
      y: 575,
      width: 410,
      fontSize: 12,
      maxLines: 2,
    },
  ];
}

function _getHeaderAndFooterSlots(
  context: Readonly<HandoverBuildContext>,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot[] {
  const { input, theme } = context;
  const specs = [..._getHeaderSpecs(input), ..._getFooterSpecs(input)];
  return specs.map((spec) => {
    const baseSlot = getStockLabelSlot(
      theme,
      HANDOVER_ITEM,
      spec.fieldPath,
      spec.text,
      spec.x,
      spec.y,
      spec.width,
      spec.fontSize,
      spec.maxLines,
    );
    return _finalizeOutsideSlot(context, baseSlot, obstacles);
  });
}

function _getGoodsRowSlots(
  context: Readonly<HandoverBuildContext>,
  obstacles: readonly StockObstacleBox[],
): TextSlot[] {
  const { input, theme } = context;
  return input.contents.flatMap((content, index) => {
    const labelSlot = _finalizeOutsideSlot(
      context,
      getStockLabelSlot(
        theme,
        HANDOVER_ITEM,
        ["contents", index, "label"],
        content.label,
        40,
        182 + index * 80,
        142,
        12,
        4,
      ),
      obstacles,
    );
    if (!input.showQuantityList) {
      return [labelSlot];
    }
    const quantityBase = getStockRawSlot(theme, {
      item: HANDOVER_ITEM,
      slotId: `contents.${index}.quantity`,
      fieldPath: ["contents", index],
      text: `${content.offeredUnits} → ${content.selectedUnits}`,
      x: 40,
      y: 239 + index * 80,
      width: STOCK_TEXT_CANVAS.width - 40,
      anchor: "start",
      roleName: "data",
      nativeAttributes: true,
    });
    return [labelSlot, _finalizeOutsideSlot(context, quantityBase, obstacles)];
  });
}

function _clampClearedSlot(slot: TextSlot): TextSlot {
  return slot.availableBounds
    ? {
        ...slot,
        availableBounds: getIntersectedStockBounds(
          slot.availableBounds,
          slot.availableBounds,
        ),
      }
    : slot;
}

/**
 * Declares participant, goods row, quantity list, receipt, and acknowledgement
 * text slots for `recipient-confirmed-handover` across every animated pose.
 */
export function getRecipientConfirmedHandoverTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const timeline = getHandoverTimelineFromTheme(input, theme);
  const metrics = getHandoverThemeMetrics(theme);
  const context: HandoverBuildContext = { input, theme, timeline, metrics };
  const outsideObstacles = timeline.flatMap((pose) => {
    return getHandoverOutsideObstaclesForPose(input, pose, metrics);
  });
  const slots: TextSlot[] = [
    ..._getHeaderAndFooterSlots(context, outsideObstacles),
    ..._getGoodsRowSlots(context, outsideObstacles),
    ...getHandoverReceiptSlots(context),
  ];
  return withStockTextClearance(
    slots,
    getHandoverClearanceRelations(input),
  ).map(_clampClearedSlot);
}
