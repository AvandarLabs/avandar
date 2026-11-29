import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  CUSTODY_TRANSFER_ITEM,
  createCustodyNeighbor,
  getCustodySlotDiagnostic,
  getCustodyThemeMetrics,
  getCustodyTimelineFromTheme,
  type CustodyFramePose,
  type CustodyThemeMetrics,
} from "../CustodyTransferTextGeometry";
import { getCustodyClearanceRelations } from "./getCustodyClearanceRelations";
import { getCustodyObstaclesForPose } from "./getCustodyObstaclesForPose";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CustodyTransfer.schema";

type CustodyBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly CustodyFramePose[];
  metrics: Readonly<CustodyThemeMetrics>;
};

function _finalizeSlot(
  context: Readonly<CustodyBuildContext>,
  baseSlot: WrappedTextSlot,
  isVisible: (pose: Readonly<CustodyFramePose>) => boolean,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const obstacles = timeline.filter(isVisible).flatMap((pose) => {
    return getCustodyObstaclesForPose(input, pose, metrics);
  });
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: {
        left: STOCK_TEXT_CANVAS.x,
        top: STOCK_TEXT_CANVAS.y,
        right: STOCK_TEXT_CANVAS.width,
        bottom: STOCK_TEXT_CANVAS.height,
      },
      obstacles,
    }),
    ...getCustodySlotDiagnostic({
      theme,
      boxNeighbor:
        input.objectShape === "key"
          ? undefined
          : createCustodyNeighbor("object.body", "sketch.box"),
      shapeNeighbor: createCustodyNeighbor("support.bracket", "sketch.shape"),
      motionNeighbor: createCustodyNeighbor(
        "support.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _getObjectSlots(
  context: Readonly<CustodyBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const isVisible = (pose: Readonly<CustodyFramePose>) => {
    return pose.objectVisible;
  };
  const labelSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CUSTODY_TRANSFER_ITEM,
      ["object", "label"],
      input.object.label,
      480,
      108,
      700,
      18,
      2,
    ),
    anchor: "middle",
  };
  const detailSlots = input.object.details.map((text, index) => {
    const detailBase = getStockLabelSlot(
      theme,
      CUSTODY_TRANSFER_ITEM,
      ["object", "details", index],
      text,
      534,
      260 + index * 35,
      310,
      14,
      2,
    );
    return _finalizeSlot(context, detailBase, isVisible);
  });
  return [_finalizeSlot(context, labelSlot, isVisible), ...detailSlots];
}

function _getHolderSlots(
  context: Readonly<CustodyBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const isCaptionVisible = (pose: Readonly<CustodyFramePose>) => {
    return pose.captionsVisible;
  };
  const senderSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CUSTODY_TRANSFER_ITEM,
      ["holders", "sender"],
      input.holders.sender,
      240,
      165,
      300,
      18,
      3,
    ),
    anchor: "middle",
  };
  const recipientSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CUSTODY_TRANSFER_ITEM,
      ["holders", "recipient"],
      input.holders.recipient,
      720,
      165,
      300,
      18,
      3,
    ),
    anchor: "middle",
  };
  return [
    _finalizeSlot(context, senderSlot, isCaptionVisible),
    _finalizeSlot(context, recipientSlot, isCaptionVisible),
  ];
}

function _getStatusSlots(
  context: Readonly<CustodyBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const finalStatusField =
    input.outcome === "accepted" ? "accepted" : "waiting";
  const offeredSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CUSTODY_TRANSFER_ITEM,
      ["copy", "offered"],
      input.copy.offered,
      480,
      68,
      800,
      20,
      2,
    ),
    anchor: "middle",
  };
  const finalStatusSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CUSTODY_TRANSFER_ITEM,
      ["copy", finalStatusField],
      input.copy[finalStatusField],
      480,
      68,
      800,
      20,
      2,
    ),
    anchor: "middle",
  };
  return [
    _finalizeSlot(context, offeredSlot, (pose) => {
      return pose.captionsVisible && pose.frame < 72;
    }),
    _finalizeSlot(context, finalStatusSlot, (pose) => {
      return pose.captionsVisible && pose.frame >= 72;
    }),
  ];
}

function _getFooterSlots(
  context: Readonly<CustodyBuildContext>,
): WrappedTextSlot[] {
  const { input, theme } = context;
  const isCaptionVisible = (pose: Readonly<CustodyFramePose>) => {
    return pose.captionsVisible;
  };
  const responsibleSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CUSTODY_TRANSFER_ITEM,
      ["copy", "responsible"],
      input.copy.responsible,
      480,
      468,
      800,
      16,
      2,
    ),
    anchor: "middle",
  };
  const exampleSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      CUSTODY_TRANSFER_ITEM,
      ["copy", "example"],
      input.copy.example,
      480,
      550,
      800,
      14,
      2,
    ),
    anchor: "middle",
  };
  return [
    _finalizeSlot(context, responsibleSlot, isCaptionVisible),
    _finalizeSlot(context, exampleSlot, isCaptionVisible),
  ];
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
 * Declares object, detail, holder, status, and footer text slots for
 * `custody-transfer` when `showLabels` is enabled, or `[]` when hidden.
 */
export function getCustodyTransferTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  if (!input.showLabels) {
    return [];
  }
  const context: CustodyBuildContext = {
    input,
    theme,
    timeline: getCustodyTimelineFromTheme(input, theme),
    metrics: getCustodyThemeMetrics(theme),
  };
  const slots = [
    ..._getObjectSlots(context),
    ..._getHolderSlots(context),
    ..._getStatusSlots(context),
    ..._getFooterSlots(context),
  ];
  return withStockTextClearance(slots, getCustodyClearanceRelations(input)).map(
    _clampClearedSlot,
  );
}
