import { isNonNullish } from "@avandar/utils";
import { makeVideoMotionScalesFromTokens } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionScalesFromTokens";
import { getMotionEasingProgressFromTheme } from "../../../primitives/getMotionEasingProgressFromTheme";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../SharedWorkshopBooking.schema";
import type {
  WorkshopFramePose,
  WorkshopRequestPose,
} from "../SharedWorkshopBookingTextGeometry";

type BookingOrder = Readonly<{
  count: number;
  orderByRequestId: ReadonlyMap<string, number>;
}>;

type StripPosition = Readonly<{
  x: number;
  y: number;
  stripWidth: number;
  requestedX: number;
  requestedY: number;
  hasBooking: boolean;
  horizontal: number;
  vertical: number;
}>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, from: number, to: number): number {
  return from + (to - from) * progress;
}

function _getSlotIndex(
  input: Readonly<Input>,
  slotId: string | undefined,
): number {
  return input.timeSlots.findIndex((slot) => {
    return slot.id === slotId;
  });
}

function _getBookingOrder(input: Readonly<Input>): BookingOrder {
  const booked = input.requests
    .filter((request) => {
      return isNonNullish(request.agreedSlotId);
    })
    .sort((first, second) => {
      return (
        _getSlotIndex(input, first.agreedSlotId ?? undefined) -
        _getSlotIndex(input, second.agreedSlotId ?? undefined)
      );
    });
  return {
    count: booked.length,
    orderByRequestId: new Map(
      booked.map((request, order) => {
        return [request.id, order];
      }),
    ),
  };
}

function _getUseProgress(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  order: number,
  bookingCount: number,
): number {
  if (!input.showUsageTurns || order < 0) {
    return 0;
  }
  const duration = 44 / Math.max(bookingCount, 1);
  const turnAt = 108 + order * duration;
  const enter = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: turnAt,
    authoredFrames: 5,
  });
  const leave = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: turnAt + duration - 5,
    authoredFrames: 5,
  });
  return enter * (1 - leave);
}

function _getHandStrokeState(
  theme: ResolvedVideoTheme,
  frame: number,
  use: number,
): { stroke: number; strokeForward: number; strokeBack: number } {
  if (use !== 1) {
    return { stroke: 0, strokeForward: 0, strokeBack: 0 };
  }
  const phase = frame % 6;
  const unscaledHalf = 3 * theme.semantic.motion.tempo;
  const strokeForward = getMotionEasingProgressFromTheme({
    theme,
    kind: "entrance",
    frame: phase,
    startFrame: 0,
    authoredFrames: unscaledHalf,
  });
  const strokeBack = getMotionEasingProgressFromTheme({
    theme,
    kind: "exit",
    frame: phase,
    startFrame: 3,
    authoredFrames: unscaledHalf,
  });
  return {
    stroke: strokeForward * (1 - strokeBack),
    strokeForward,
    strokeBack,
  };
}

function _getStripTravel(
  theme: ResolvedVideoTheme,
  frame: number,
  index: number,
  hasBooking: boolean,
): { horizontal: number; vertical: number } {
  if (!hasBooking) {
    return { horizontal: 0, vertical: 0 };
  }
  const { scaleStagger } = makeVideoMotionScalesFromTokens(
    theme.semantic.motion,
  );
  return {
    horizontal: getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 36 + index * scaleStagger(3),
      authoredFrames: 30,
    }),
    vertical: getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 75 + index * scaleStagger(3),
      authoredFrames: 24,
    }),
  };
}

function _getRequestStripPosition(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  index: number,
): StripPosition {
  const request = input.requests[index];
  const slotWidth = 540 / input.timeSlots.length;
  const hasBooking = isNonNullish(request.agreedSlotId);
  const { horizontal, vertical } = _getStripTravel(
    theme,
    frame,
    index,
    hasBooking,
  );
  const requestedX =
    390 + _getSlotIndex(input, request.requestedSlotId) * slotWidth;
  const requestedY = 170 + index * 66;
  return {
    x: _mix(
      horizontal,
      requestedX,
      390 + _getSlotIndex(input, request.agreedSlotId ?? undefined) * slotWidth,
    ),
    y: _mix(vertical, requestedY, 440),
    stripWidth: slotWidth - 12,
    requestedX,
    requestedY,
    hasBooking,
    horizontal,
    vertical,
  };
}

function _sampleRequestPose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  index: number,
  orderInfo: BookingOrder,
): WorkshopRequestPose {
  const strip = _getRequestStripPosition(input, theme, frame, index);
  const order = orderInfo.orderByRequestId.get(input.requests[index].id) ?? -1;
  const use = _getUseProgress(input, theme, frame, order, orderInfo.count);
  const { stroke, strokeForward, strokeBack } = _getHandStrokeState(
    theme,
    frame,
    use,
  );
  const handOffsetX = input.machine.kind === "workbench" ? stroke * 10 : 0;
  const handOffsetY = input.machine.kind === "sewing-machine" ? stroke * 4 : 0;
  return {
    x: strip.x,
    y: strip.y,
    width: strip.stripWidth,
    requestedX: strip.requestedX,
    requestedY: strip.requestedY,
    hasBooking: strip.hasBooking,
    horizontal: strip.horizontal,
    vertical: strip.vertical,
    use,
    strokeForward,
    strokeBack,
    personX: _mix(use, strip.x + strip.stripWidth / 2, 210),
    personY: _mix(use, strip.y - 28, 380),
    handX: _mix(use, strip.x + strip.stripWidth / 2, 240 + handOffsetX),
    handY: _mix(use, strip.y, 405 - handOffsetY),
  };
}

/** Samples request strip, person, and hand poses across all 180 frames. */
export function getWorkshopTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): WorkshopFramePose[] {
  const orderInfo = _getBookingOrder(input);
  return LOOP_FRAMES.map((frame) => {
    return {
      frame,
      requests: input.requests.map((_request, index) => {
        return _sampleRequestPose(input, theme, frame, index, orderInfo);
      }),
    };
  });
}
