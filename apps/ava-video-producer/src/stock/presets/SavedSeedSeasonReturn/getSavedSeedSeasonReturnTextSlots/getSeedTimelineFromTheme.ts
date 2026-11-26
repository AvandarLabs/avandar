import { getMotionEasingProgressFromTheme } from "../../../primitives/getMotionEasingProgressFromTheme";
import { getSeedBalancesFromInput } from "../getSeedBalancesFromInput";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../SavedSeedSeasonReturn.schema";

/** Transfer, lid, furrow, and cultivator hand geometry at one frame. */
export type SeedFramePose = {
  frame: number;
  lidOpen: number;
  reservePosition: Readonly<{ x: number; y: number }>;
  lossPosition: Readonly<{ x: number; y: number }>;
  sownPosition: Readonly<{ x: number; y: number }>;
  hand: Readonly<{
    x: number;
    y: number;
    action?: "reservation" | "loss" | "furrow" | "sowing";
  }>;
  furrowX2: number;
};

type Point = Readonly<{ x: number; y: number }>;

type HandPoseOptions = {
  theme: ResolvedVideoTheme;
  frame: number;
  balances: ReturnType<typeof getSeedBalancesFromInput>;
  reservePosition: Point;
  lossPosition: Point;
  sownPosition: Point;
  furrowX2: number;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

function _mix(progress: number, from: number, to: number): number {
  return from + (to - from) * progress;
}

function _ramp(
  theme: ResolvedVideoTheme,
  kind: "travel" | "entrance",
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind,
    frame,
    startFrame,
    authoredFrames,
  });
}

function _transfer(
  theme: ResolvedVideoTheme,
  frame: number,
  start: number,
  fromX: number,
  toX: number,
  duration: number,
): Point {
  const third = duration / 3;
  const unscaledThird = third * theme.semantic.motion.tempo;
  const lift = _ramp(theme, "travel", frame, start, unscaledThird);
  const across = _ramp(theme, "travel", frame, start + third, unscaledThird);
  const drop = _ramp(theme, "travel", frame, start + 2 * third, unscaledThird);
  return { x: _mix(across, fromX, toX), y: 385 - 110 * lift + 110 * drop };
}

function _travel(
  theme: ResolvedVideoTheme,
  frame: number,
  at: number,
  duration: number,
  from: Point,
  to: Point,
): Point {
  const progress = _ramp(
    theme,
    "travel",
    frame,
    at,
    duration * theme.semantic.motion.tempo,
  );
  return { x: _mix(progress, from.x, to.x), y: _mix(progress, from.y, to.y) };
}

function _getLidOpening(
  theme: ResolvedVideoTheme,
  frame: number,
  loss: number,
): number {
  const { chip, whip } = theme.semantic.motion;
  const lossOpening =
    loss > 0
      ? _ramp(theme, "travel", frame, 68, chip) *
        (1 - _ramp(theme, "travel", frame, 92, whip))
      : 0;
  return (
    1 -
    _ramp(theme, "travel", frame, 49, 7) +
    lossOpening +
    _ramp(theme, "travel", frame, 101, 10)
  );
}

function _getSowingHandPose(
  options: Readonly<HandPoseOptions>,
  lossEnd: Point,
): SeedFramePose["hand"] {
  const { theme, frame, balances, sownPosition, furrowX2 } = options;
  const { sown, remaining, scale } = balances;
  if (sown === 0) {
    return lossEnd;
  }
  if (frame < 108) {
    return _travel(theme, frame, 100, 8, lossEnd, { x: 738, y: 399 });
  }
  if (frame <= 116) {
    return { x: furrowX2, y: 399, action: "furrow" };
  }
  if (frame < 124) {
    return _travel(
      theme,
      frame,
      116,
      8,
      { x: 918, y: 399 },
      { x: 288 + (remaining + sown / 2) * scale, y: 385 },
    );
  }
  return {
    x: sownPosition.x + (sown * scale) / 2,
    y: sownPosition.y,
    action: frame <= 144 ? "sowing" : undefined,
  };
}

function _getPostReservationHand(
  options: Readonly<HandPoseOptions>,
): SeedFramePose["hand"] {
  const { theme, frame, balances, lossPosition } = options;
  const { reserve, loss, sown, remaining, scale } = balances;
  const reserveEnd: Point = { x: 288 + (reserve * scale) / 2, y: 385 };
  const lossEnd: Point =
    loss > 0 ? { x: 518 + (loss * scale) / 2, y: 385 } : reserveEnd;
  if (frame < 74) {
    const lossStart: Point = {
      x: 288 + (remaining + sown + loss / 2) * scale,
      y: 385,
    };
    return _travel(
      theme,
      frame,
      68,
      6,
      reserveEnd,
      loss > 0 ? lossStart : reserveEnd,
    );
  }
  if (frame <= 100 && loss > 0) {
    return {
      x: lossPosition.x + (loss * scale) / 2,
      y: lossPosition.y,
      action: "loss",
    };
  }
  return _getSowingHandPose(options, lossEnd);
}

function _getHandPose(
  options: Readonly<HandPoseOptions>,
): SeedFramePose["hand"] {
  const { theme, frame, balances, reservePosition } = options;
  if (balances.reserve === 0) {
    return { x: 280, y: 330 };
  }
  const reserveHand: Point = {
    x: reservePosition.x + (balances.reserve * balances.scale) / 2,
    y: reservePosition.y,
  };
  if (frame < 12) {
    return _travel(theme, frame, 0, 12, { x: 280, y: 330 }, reserveHand);
  }
  if (frame <= 48) {
    return { ...reserveHand, action: "reservation" };
  }
  return _getPostReservationHand(options);
}

function _getTransfers(
  frame: number,
  balances: ReturnType<typeof getSeedBalancesFromInput>,
  theme: ResolvedVideoTheme,
): { reservePosition: Point; lossPosition: Point; sownPosition: Point } {
  const { current, remaining, sown, scale } = balances;
  return {
    reservePosition: _transfer(theme, frame, 12, 58 + current * scale, 288, 36),
    lossPosition: _transfer(
      theme,
      frame,
      74,
      288 + (remaining + sown) * scale,
      518,
      26,
    ),
    sownPosition: _transfer(
      theme,
      frame,
      124,
      288 + remaining * scale,
      738,
      20,
    ),
  };
}

function _samplePose(
  frame: number,
  balances: ReturnType<typeof getSeedBalancesFromInput>,
  theme: ResolvedVideoTheme,
): SeedFramePose {
  const { reservePosition, lossPosition, sownPosition } = _getTransfers(
    frame,
    balances,
    theme,
  );
  const furrowX2 =
    738 +
    180 * _ramp(theme, "entrance", frame, 108, theme.semantic.motion.whip);
  return {
    frame,
    lidOpen: _getLidOpening(theme, frame, balances.loss),
    reservePosition,
    lossPosition,
    sownPosition,
    hand: _getHandPose({
      theme,
      frame,
      balances,
      reservePosition,
      lossPosition,
      sownPosition,
      furrowX2,
    }),
    furrowX2,
  };
}

/** Samples transfers, jar lid, furrow, and hand poses across 180 frames. */
export function getSeedTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SeedFramePose[] {
  const balances = getSeedBalancesFromInput(input);
  return LOOP_FRAMES.map((frame) => {
    return _samplePose(frame, balances, theme);
  });
}
