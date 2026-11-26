import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SharedWorkshopBooking.schema";

/** Stock preset identity for Shared Workshop Booking text slots. */
export const SHARED_WORKSHOP_ITEM = "shared-workshop-booking";

/** Half-width of unscaled 1 px SVG strokes in Shared Workshop Booking. */
export const WORKSHOP_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths from the active video theme. */
export type WorkshopThemeMetrics = {
  outlineHalf: number;
  defaultHalf: number;
  emphasisHalf: number;
  machineHalf: number;
  personHalf: number;
};

/** One request's strip, person, hand, and usage state at a single frame. */
export type WorkshopRequestPose = {
  x: number;
  y: number;
  width: number;
  requestedX: number;
  requestedY: number;
  hasBooking: boolean;
  vertical: number;
  use: number;
  personX: number;
  personY: number;
  handX: number;
  handY: number;
};

/** All request poses sampled at one integer loop frame. */
export type WorkshopFramePose = {
  frame: number;
  requests: readonly WorkshopRequestPose[];
};

type MotionKind = "travel" | "entrance" | "exit";

type WorkshopDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: readonly MotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

type WorkshopSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type BookingOrder = Readonly<{
  count: number;
  orderByRequestId: ReadonlyMap<string, number>;
}>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, from: number, to: number): number {
  return from + (to - from) * progress;
}

function _getSlotIndex(input: Readonly<Input>, slotId: string | null): number {
  return input.timeSlots.findIndex((slot) => {
    return slot.id === slotId;
  });
}

function _getBookingOrder(input: Readonly<Input>): BookingOrder {
  const booked = input.requests
    .filter((request) => {
      return request.agreedSlotId !== null;
    })
    .sort((first, second) => {
      return (
        _getSlotIndex(input, first.agreedSlotId) -
        _getSlotIndex(input, second.agreedSlotId)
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

function _getHandStroke(
  theme: ResolvedVideoTheme,
  frame: number,
  use: number,
): number {
  if (use !== 1) {
    return 0;
  }
  const phase = frame % 6;
  const unscaledHalf = 3 * theme.semantic.motion.tempo;
  const forward = getMotionEasingProgressFromTheme({
    theme,
    kind: "entrance",
    frame: phase,
    startFrame: 0,
    authoredFrames: unscaledHalf,
  });
  const back = getMotionEasingProgressFromTheme({
    theme,
    kind: "exit",
    frame: phase,
    startFrame: 3,
    authoredFrames: unscaledHalf,
  });
  return forward * (1 - back);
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
  const { scaleStagger } = createVideoMotionScalesFromTokens(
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

function _sampleRequestPose(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  frame: number,
  index: number,
  orderInfo: BookingOrder,
): WorkshopRequestPose {
  const request = input.requests[index];
  const slotWidth = 540 / input.timeSlots.length;
  const stripWidth = slotWidth - 12;
  const requestedIndex = _getSlotIndex(input, request.requestedSlotId);
  const agreedIndex = _getSlotIndex(input, request.agreedSlotId);
  const hasBooking = request.agreedSlotId !== null;
  const { horizontal, vertical } = _getStripTravel(
    theme,
    frame,
    index,
    hasBooking,
  );
  const requestedX = 390 + requestedIndex * slotWidth;
  const requestedY = 170 + index * 66;
  const x = _mix(horizontal, requestedX, 390 + agreedIndex * slotWidth);
  const y = _mix(vertical, requestedY, 440);
  const order = orderInfo.orderByRequestId.get(request.id) ?? -1;
  const use = _getUseProgress(input, theme, frame, order, orderInfo.count);
  const stroke = _getHandStroke(theme, frame, use);
  const handOffsetX = input.machine.kind === "workbench" ? stroke * 10 : 0;
  const handOffsetY = input.machine.kind === "sewing-machine" ? stroke * 4 : 0;
  return {
    x,
    y,
    width: stripWidth,
    requestedX,
    requestedY,
    hasBooking,
    vertical,
    use,
    personX: _mix(use, x + stripWidth / 2, 210),
    personY: _mix(use, y - 28, 380),
    handX: _mix(use, x + stripWidth / 2, 240 + handOffsetX),
    handY: _mix(use, y, 405 - handOffsetY),
  };
}

/** Returns scaled stroke half-widths for Shared Workshop Booking shapes. */
export function getWorkshopThemeMetrics(
  theme: ResolvedVideoTheme,
): WorkshopThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    machineHalf: scales.stroke(5) / 2,
    personHalf: scales.stroke(2.5) / 2,
  };
}

/** Creates a non-text neighbor identity for workshop geometry diagnostics. */
export function createWorkshopNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return { item: SHARED_WORKSHOP_ITEM, slotId, fieldPath: [], tokenPath };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getWorkshopSlotDiagnostic(
  options: Readonly<WorkshopDiagnosticOptions>,
): WorkshopSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionKinds, motionNeighbor } =
    options;
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (!motionKinds || motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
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
