import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type {
  PrivateCaseFramePose,
  PrivateCaseThemeMetrics,
} from "../PrivateCaseConversationTextGeometry";
import type {
  PrivateCaseSlotSpec,
  RoomContainer,
} from "./getPrivateCaseSlotSpecs";

const MEETING_ROOM: StockTextRectangle = {
  x: 48,
  y: 150,
  width: 550,
  height: 380,
};
const WAITING_ROOM: StockTextRectangle = {
  x: 650,
  y: 150,
  width: 262,
  height: 380,
};

function _getRoomInteriorBounds(
  slot: WrappedTextSlot,
  room: Readonly<StockTextRectangle>,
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

/** Clamps `cleared` to the rounded room interior enclosing a slot container. */
export function applyPrivateCaseRoomBounds(
  slot: WrappedTextSlot,
  cleared: Readonly<StockTextRectangle>,
  container: RoomContainer,
  metrics: Readonly<PrivateCaseThemeMetrics>,
): StockTextRectangle {
  if (container === "meeting") {
    return getIntersectedStockBounds(
      cleared,
      _getRoomInteriorBounds(slot, MEETING_ROOM, metrics),
    );
  }
  if (container === "waiting") {
    return getIntersectedStockBounds(
      cleared,
      _getRoomInteriorBounds(slot, WAITING_ROOM, metrics),
    );
  }
  if (container === "supporter-transit") {
    const meetingBounds = _getRoomInteriorBounds(slot, MEETING_ROOM, metrics);
    const waitingBounds = _getRoomInteriorBounds(
      slot,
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

/** Precomputes viewport-shifted canvas bounds across all visible poses. */
export function getPrivateCasePoseCanvasBase(
  baseRect: Readonly<StockTextRectangle>,
  spec: Readonly<PrivateCaseSlotSpec>,
  visiblePoses: readonly PrivateCaseFramePose[],
): StockTextRectangle {
  if (spec.container !== "supporter-transit") {
    return baseRect;
  }
  return visiblePoses.reduce<StockTextRectangle>((current, pose) => {
    const deltaX = pose.supporterX - 105 - spec.x;
    return getIntersectedStockBounds(current, {
      x: STOCK_TEXT_CANVAS.x - deltaX,
      y: STOCK_TEXT_CANVAS.y,
      width: STOCK_TEXT_CANVAS.width,
      height: STOCK_TEXT_CANVAS.height,
    });
  }, baseRect);
}
