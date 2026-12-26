import { Motion } from "../../../motion";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { getSeedSceneFromFrame } from "./getSeedSceneFromFrame";

type Point = {
  x: number;
  y: number;
};
type Hand = Point & {
  action?: "reservation" | "loss" | "furrow" | "sowing";
};
type Travel = {
  frame: number;
  at: number;
  duration: number;
  from: Point;
  to: Point;
  motion: VideoMotion;
};
function _travel({
  frame,
  at,
  duration,
  from,
  to,
  motion,
}: Readonly<Travel>): Point {
  const progress = motion.ramp(frame, at, duration, motion.travel.easing);
  return {
    x: Motion.mix({
      t: progress,
      from: from.x,
      to: to.x,
    }),
    y: Motion.mix({
      t: progress,
      from: from.y,
      to: to.y,
    }),
  };
}
type SowingHandArgs = Readonly<{
  scene: ReturnType<typeof getSeedSceneFromFrame>;
  frame: number;
  lossEnd: Point;
  motion: VideoMotion;
}>;
function _getSowingHand({
  scene,
  frame,
  lossEnd,
  motion,
}: SowingHandArgs): Hand {
  const { sown, remaining, scale } = scene;
  if (sown === 0) {
    return lossEnd;
  }
  if (frame < 108) {
    return _travel({
      frame,
      at: 100,
      duration: 8,
      from: lossEnd,
      to: { x: 738, y: 399 },
      motion,
    });
  }
  if (frame <= 116) {
    return {
      x:
        738 +
        180 * motion.ramp(frame, 108, motion.whip, motion.entrance.easing),
      y: 399,
      action: "furrow",
    };
  }
  if (frame < 124) {
    return _travel({
      frame,
      at: 116,
      duration: 8,
      from: { x: 918, y: 399 },
      to: { x: 288 + (remaining + sown / 2) * scale, y: 385 },
      motion,
    });
  }
  return {
    x: scene.sownPosition.x + (sown * scale) / 2,
    y: scene.sownPosition.y,
    action: frame <= 144 ? "sowing" : undefined,
  };
}
/** The hand moves from its reserved seed to loss handling and sowing. */
function _getHandAfterReservationFromSceneAndFrame({
  scene,
  frame,
  motion,
}: Readonly<{
  scene: ReturnType<typeof getSeedSceneFromFrame>;
  frame: number;
  motion: VideoMotion;
}>): Hand {
  const { reserve, loss, sown, remaining, scale } = scene;
  const reserveEnd = { x: 288 + (reserve * scale) / 2, y: 385 };
  const lossStart = { x: 288 + (remaining + sown + loss / 2) * scale, y: 385 };
  const lossEnd =
    loss > 0 ? { x: 518 + (loss * scale) / 2, y: 385 } : reserveEnd;
  return frame < 74
    ? _travel({
        frame,
        at: 68,
        duration: 6,
        from: reserveEnd,
        to: loss > 0 ? lossStart : reserveEnd,
        motion,
      })
    : frame <= 100 && loss > 0
      ? {
          x: scene.lossPosition.x + (loss * scale) / 2,
          y: scene.lossPosition.y,
          action: "loss",
        }
      : _getSowingHand({ scene, frame, lossEnd, motion });
}

/**
 * Continuous empty-hand travel connects contact with each real material band.
 */
export function getCultivatorHandFromFrame({
  scene,
  frame,
  motion,
}: Readonly<{
  scene: ReturnType<typeof getSeedSceneFromFrame>;
  frame: number;
  motion: VideoMotion;
}>): Hand {
  const { reserve, scale } = scene;
  if (reserve === 0) {
    return { x: 280, y: 330 };
  }
  const reserveHand = {
    ...scene.reservePosition,
    x: scene.reservePosition.x + (reserve * scale) / 2,
  };
  return frame < 12
    ? _travel({
        frame,
        at: 0,
        duration: 12,
        from: { x: 280, y: 330 },
        to: reserveHand,
        motion,
      })
    : frame <= 48
      ? { ...reserveHand, action: "reservation" }
      : _getHandAfterReservationFromSceneAndFrame({ scene, frame, motion });
}
