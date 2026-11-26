import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  PRIVATE_CASE_ITEM,
  createPrivateCaseNeighbor,
  getPrivateCaseSlotDiagnostic,
  getPrivateCaseThemeMetrics,
  getPrivateCaseTimelineFromTheme,
  type PrivateCaseFramePose,
  type PrivateCaseThemeMetrics,
} from "../PrivateCaseConversationTextGeometry";
import { getPrivateCaseClearanceRelations } from "./getPrivateCaseClearanceRelations";
import { getPrivateCaseObstaclesForPose } from "./getPrivateCaseObstaclesForPose";
import {
  getPrivateCaseSlotSpecs,
  type PrivateCaseSlotSpec,
  type RoomContainer,
} from "./getPrivateCaseSlotSpecs";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../PrivateCaseConversation.schema";

type PrivateCaseBuildContext = {
  input: Readonly<Input>;
  theme: ResolvedVideoTheme;
  timeline: readonly PrivateCaseFramePose[];
  metrics: Readonly<PrivateCaseThemeMetrics>;
};

const MEETING_ROOM = { x: 48, y: 150, width: 550, height: 380 } as const;
const WAITING_ROOM = { x: 650, y: 150, width: 262, height: 380 } as const;

function _getRoomInteriorBounds(
  slot: WrappedTextSlot,
  room: Readonly<{ x: number; y: number; width: number; height: number }>,
  metrics: Readonly<PrivateCaseThemeMetrics>,
  shiftX = 0,
): StockTextRectangle {
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: room.width,
    height: room.height,
    radius: metrics.roomRadius,
    stroke: metrics.roomHalf,
    top: room.y,
  });
  const totalInset = metrics.roomHalf + inset;
  const left = room.x + totalInset - shiftX;
  const right = room.x + room.width - totalInset - shiftX;
  return {
    x: left,
    y: room.y + metrics.roomHalf,
    width: Math.max(0.01, right - left),
    height: Math.max(0.01, room.height - metrics.roomHalf * 2),
  };
}

function _applyRoomBounds(
  baseSlot: WrappedTextSlot,
  cleared: Readonly<StockTextRectangle>,
  container: RoomContainer,
  metrics: Readonly<PrivateCaseThemeMetrics>,
): StockTextRectangle {
  if (container === "meeting") {
    return getIntersectedStockBounds(
      cleared,
      _getRoomInteriorBounds(baseSlot, MEETING_ROOM, metrics),
    );
  }
  if (container === "waiting") {
    return getIntersectedStockBounds(
      cleared,
      _getRoomInteriorBounds(baseSlot, WAITING_ROOM, metrics),
    );
  }
  if (container === "supporter-transit") {
    const meetingBounds = _getRoomInteriorBounds(
      baseSlot,
      MEETING_ROOM,
      metrics,
    );
    const waitingBounds = _getRoomInteriorBounds(
      baseSlot,
      WAITING_ROOM,
      metrics,
      450,
    );
    return getIntersectedStockBounds(
      getIntersectedStockBounds(cleared, meetingBounds),
      waitingBounds,
    );
  }
  return cleared;
}

function _buildClearedSlot(
  context: Readonly<PrivateCaseBuildContext>,
  spec: Readonly<PrivateCaseSlotSpec>,
): WrappedTextSlot {
  const { input, theme, timeline, metrics } = context;
  const baseSlot = getStockLabelSlot(
    theme,
    PRIVATE_CASE_ITEM,
    spec.fieldPath,
    spec.text,
    spec.x,
    spec.y,
    spec.width,
    spec.fontSize,
    spec.maxLines,
  );
  const bands = getStockSlotLineBounds(baseSlot);
  const visiblePoses = spec.requiresWaitingVisible
    ? timeline.filter((pose) => {
        return pose.waitingOpacity > 0;
      })
    : timeline;
  const obstacles = visiblePoses.flatMap((pose) => {
    const deltaX =
      spec.container === "supporter-transit"
        ? pose.supporterX - 105 - spec.x
        : 0;
    return getPrivateCaseObstaclesForPose(input, pose, metrics, deltaX);
  });
  const cleared = getBoundsClearedOfObstacles({
    bands,
    initial: {
      left: STOCK_TEXT_CANVAS.x,
      top: STOCK_TEXT_CANVAS.y,
      right: STOCK_TEXT_CANVAS.width,
      bottom: STOCK_TEXT_CANVAS.height,
    },
    obstacles,
  });
  return {
    ...baseSlot,
    availableBounds: _applyRoomBounds(
      baseSlot,
      cleared,
      spec.container,
      metrics,
    ),
    ...getPrivateCaseSlotDiagnostic({
      theme,
      boxNeighbor: spec.hasBoxNeighbor
        ? createPrivateCaseNeighbor("conversation.rooms", "sketch.box")
        : undefined,
      shapeNeighbor: spec.hasShapeNeighbor
        ? createPrivateCaseNeighbor("conversation.partition", "sketch.shape")
        : undefined,
      motionNeighbor: createPrivateCaseNeighbor(
        "conversation.motion",
        "motion.travel.easing",
      ),
    }),
  };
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
 * Declares header, room, acknowledgement, and participant label slots for
 * `private-case-conversation`, checking moving supporter transit and rounded
 * room boundaries across all 180 frames.
 */
export function getPrivateCaseConversationTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const context: PrivateCaseBuildContext = {
    input,
    theme,
    timeline: getPrivateCaseTimelineFromTheme(input, theme),
    metrics: getPrivateCaseThemeMetrics(theme),
  };
  const slots = getPrivateCaseSlotSpecs(input).map((spec) => {
    return _buildClearedSlot(context, spec);
  });
  return withStockTextClearance(
    slots,
    getPrivateCaseClearanceRelations(input),
  ).map(_clampClearedSlot);
}
