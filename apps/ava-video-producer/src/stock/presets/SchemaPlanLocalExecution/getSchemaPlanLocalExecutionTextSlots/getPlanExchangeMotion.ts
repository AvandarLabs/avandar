import {
  getMotionEasingProgressFromTheme,
  getMotionRampEndFrameFromTheme,
} from "../../../primitives/getMotionEasingProgressFromTheme";
import {
  EXCHANGE_CARD_WIDTH,
  OUTBOUND_CARD_HEIGHT,
  PLAN_UNIT_HALF_STROKE,
} from "../SchemaPlanLocalExecutionTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";

function _getOutboundPoseAtFrame(
  theme: ResolvedVideoTheme,
  frame: number,
): { x: number; y: number } {
  const send = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 13,
    authoredFrames: 30,
  });
  const drop = getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame: 43,
    authoredFrames: 12,
  });
  return {
    x: 55 + (630 - 55) * send,
    y: 108 + (340 - 108) * drop,
  };
}

/**
 * Returns the highest top y-coordinate the dropping outbound card occupies in
 * the remote column at or after `fromFrame`.
 */
export function getMinOutboundTopInRemoteFromFrame(
  theme: ResolvedVideoTheme,
  fromFrame: number,
): number {
  const dropEnd = getMotionRampEndFrameFromTheme({
    theme,
    startFrame: 43,
    authoredFrames: 12,
  });
  const lastFrame = Math.max(fromFrame, dropEnd);
  const frames = Array.from(
    { length: lastFrame - fromFrame + 1 },
    (_unused, index) => {
      return fromFrame + index;
    },
  );
  return frames.reduce((minTop, frame) => {
    const pose = _getOutboundPoseAtFrame(theme, frame);
    if (pose.x + EXCHANGE_CARD_WIDTH + PLAN_UNIT_HALF_STROKE <= 640) {
      return minTop;
    }
    return Math.min(minTop, pose.y - PLAN_UNIT_HALF_STROKE);
  }, 340 - PLAN_UNIT_HALF_STROKE);
}

/**
 * Returns the lowest bottom y-coordinate the outbound card sweeps across the
 * horizontal band `[bandLeft, bandRight]` across the full timeline.
 */
export function getMaxOutboundBottomOverBand(
  theme: ResolvedVideoTheme,
  bandLeft: number,
  bandRight: number,
): number {
  const sendEnd = getMotionRampEndFrameFromTheme({
    theme,
    startFrame: 13,
    authoredFrames: 30,
  });
  const dropEnd = getMotionRampEndFrameFromTheme({
    theme,
    startFrame: 43,
    authoredFrames: 12,
  });
  const lastFrame = Math.max(sendEnd, dropEnd);
  const frames = Array.from({ length: lastFrame + 1 }, (_unused, index) => {
    return index;
  });
  return frames.reduce(
    (maxBottom, frame) => {
      const pose = _getOutboundPoseAtFrame(theme, frame);
      const cardLeft = pose.x - PLAN_UNIT_HALF_STROKE;
      const cardRight = pose.x + EXCHANGE_CARD_WIDTH + PLAN_UNIT_HALF_STROKE;
      if (cardRight <= bandLeft || cardLeft >= bandRight) {
        return maxBottom;
      }
      return Math.max(
        maxBottom,
        pose.y + OUTBOUND_CARD_HEIGHT + PLAN_UNIT_HALF_STROKE,
      );
    },
    108 + OUTBOUND_CARD_HEIGHT + PLAN_UNIT_HALF_STROKE,
  );
}

/**
 * Returns the rightmost edge of the returning inbound plan card once local
 * results appear at frame 139.
 */
export function getMaxInboundRightAtResultFrame(
  theme: ResolvedVideoTheme,
): number {
  const returnEnd = getMotionRampEndFrameFromTheme({
    theme,
    startFrame: 56,
    authoredFrames: 44,
  });
  const lastFrame = Math.max(139, returnEnd);
  const frames = Array.from(
    { length: lastFrame - 139 + 1 },
    (_unused, index) => {
      return 139 + index;
    },
  );
  return frames.reduce(
    (maxRight, frame) => {
      const returning = getMotionEasingProgressFromTheme({
        theme,
        kind: "travel",
        frame,
        startFrame: 56,
        authoredFrames: 44,
      });
      const inboundX = 630 + (60 - 630) * returning;
      return Math.max(
        maxRight,
        inboundX + EXCHANGE_CARD_WIDTH + PLAN_UNIT_HALF_STROKE,
      );
    },
    60 + EXCHANGE_CARD_WIDTH + PLAN_UNIT_HALF_STROKE,
  );
}
