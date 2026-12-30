import assert from "node:assert/strict";
import test from "node:test";
import { Motion } from "../../motion";
import { makeSceneTransitionSpecFromProps } from "../makeSceneTransitionSpecFromProps";
import { MotionSettings } from "../MotionSettings/MotionSettings";
import { getSceneTransitionStyle } from "../sceneTransitionStyleHelpers";
import type { MotionSettingsTheme } from "../MotionSettings/MotionSettings";

test("scene factory applies duration and easing to the same transition", () => {
  const transition = makeSceneTransitionSpecFromProps({
    input: {
      kind: "spatial",
      durationInFrames: 24,
      motion: { speed: 0.5, easing: "linear" },
    },
  });
  assert.equal(transition.timing.getDurationInFrames({ fps: 30 }), 48);
  assert.equal(transition.timing.getProgress({ frame: 12, fps: 30 }), 0.25);
  assert.throws(() => {
    return makeSceneTransitionSpecFromProps({
      input: { kind: "cut", durationInFrames: 0 },
    });
  }, /Cuts/);
});

test("native UI scene movement has bounded blur, exact rests and an opaque outgoing dissolve", () => {
  const props = {
    kind: "spatial" as const,
    width: 800,
    height: 450,
    motion: { preset: "gentle" as const },
  };
  assert.equal(
    getSceneTransitionStyle({ progress: 0, entering: true, props }).transform,
    "translateX(800px)",
  );
  assert.equal(
    getSceneTransitionStyle({ progress: 0.5, entering: true, props }).filter,
    "blur(6px)",
  );
  assert.equal(
    getSceneTransitionStyle({ progress: 1, entering: true, props }).transform,
    "translateX(0px)",
  );
  assert.equal(
    getSceneTransitionStyle({
      progress: 0.5,
      entering: true,
      props: { ...props, motionBlur: false },
    }).filter,
    undefined,
  );
  _assertNonSpatialTransitionStyles(props);
});

test("a spatial transition's peak blur comes from the motion options", () => {
  const style = getSceneTransitionStyle({
    progress: 0.5,
    entering: true,
    props: { kind: "spatial", motion: { transitionBlur: 24 } },
  });
  assert.equal(style.filter, "blur(24px)");
});

test("a morph starts from its themed radius and an aperture opens to its themed overscan", () => {
  const morph = getSceneTransitionStyle({
    progress: 0.5,
    entering: true,
    props: { kind: "morph", morphRadius: 24 },
  });
  assert.match(String(morph.clipPath), /round 12px\)$/);
  const aperture = getSceneTransitionStyle({
    progress: 1,
    entering: true,
    props: { kind: "aperture", apertureOverscan: 1 },
  });
  assert.equal(
    aperture.clipPath,
    `circle(${Math.hypot(1600, 840)}px at 800px 420px)`,
  );
});

/** A spatial move of 24 frames, as its timing and its layers play it. */
function _makeSpatialMove({
  theme,
  ...options
}: Pick<
  Parameters<typeof makeSceneTransitionSpecFromProps>[0]["input"],
  "blurWindow" | "isForwardOnly" | "motion"
> & { theme?: MotionSettingsTheme }) {
  const { timing, presentation } = makeSceneTransitionSpecFromProps({
    theme,
    input: { kind: "spatial", durationInFrames: 24, width: 800, ...options },
  });
  const getProgress = (frame: number) => {
    return timing.getProgress({ frame, fps: 30 });
  };
  return {
    getProgress,
    getBlur: (frame: number) => {
      const { filter } = getSceneTransitionStyle({
        progress: getProgress(frame),
        entering: true,
        props: presentation.props,
      });
      return Number(/blur\((-?[\d.e-]+)px\)/.exec(filter ?? "")?.[1] ?? 0);
    },
    props: presentation.props,
  };
}
const MOVE_FRAMES = Array.from({ length: 97 }, (_, step) => {
  return step / 4;
});

test("a blur window blurs an even move only in its middle", () => {
  const { getBlur } = _makeSpatialMove({
    blurWindow: 0.5,
    motion: { easing: "linear" },
  });
  const blurred = MOVE_FRAMES.filter((frame) => {
    return getBlur(frame) > 1e-6;
  });
  assert.equal(blurred[0], 6.25);
  assert.equal(blurred.at(-1), 17.75);
  assert.ok(getBlur(12) > getBlur(8));
  assert.ok(Math.abs(getBlur(8) - getBlur(16)) < 1e-9);
});

test("a blur window follows the fastest stretch of an uneven move", () => {
  const early = _makeSpatialMove({
    blurWindow: 0.5,
    motion: { easing: [0, 0.6, 0.2, 1] },
  });
  assert.ok(early.getBlur(3) > 0);
  assert.equal(early.getBlur(13), 0);
  const late = _makeSpatialMove({
    blurWindow: 0.5,
    motion: { easing: [0.8, 0, 1, 0.4] },
  });
  assert.equal(late.getBlur(11), 0);
  assert.ok(late.getBlur(21) > 0);
});

test("a whole blur window blurs a move as one without a window", () => {
  const windowed = _makeSpatialMove({ blurWindow: 1 });
  const plain = _makeSpatialMove({});
  assert.equal("blurSpan" in plain.props, false);
  MOVE_FRAMES.slice(1, -1).forEach((frame) => {
    assert.equal(windowed.getBlur(frame), plain.getBlur(frame), `f${frame}`);
  });
});

test("a forward move never turns back or passes its place", () => {
  const classic = MotionSettings.getClassicMotionSettingsTheme();
  const { motion } = classic;
  // Backs off before it sets out, and swings past its place before it lands.
  const easing = Motion.bezier({ x1: 0.3, y1: -0.6, x2: 0.6, y2: 1.6 });
  const theme = {
    ...classic,
    motion: { ...motion, travel: { ...motion.travel, easing } },
  };
  const plain = _makeSpatialMove({ theme });
  const forward = _makeSpatialMove({ theme, isForwardOnly: true });
  const isPast = (progress: number) => {
    return progress < 0 || progress > 1;
  };
  assert.ok(MOVE_FRAMES.map(plain.getProgress).some(isPast));
  const drawn = MOVE_FRAMES.map(forward.getProgress);
  assert.equal(drawn.some(isPast), false);
  assert.equal(drawn[0], 0);
  assert.equal(drawn.at(-1), 1);
  drawn.slice(1).forEach((progress, index) => {
    assert.ok(progress >= drawn[index], `turns back at step ${index}`);
  });
});

function _assertNonSpatialTransitionStyles(
  props: Parameters<typeof getSceneTransitionStyle>[0]["props"],
): void {
  assert.equal(
    getSceneTransitionStyle({
      progress: 0.5,
      entering: false,
      props: { kind: "dissolve" },
    }).opacity,
    1,
  );
  assert.equal(
    getSceneTransitionStyle({
      progress: 0.5,
      entering: true,
      props: { kind: "dissolve" },
    }).opacity,
    0.5,
  );
  assert.equal(
    getSceneTransitionStyle({
      progress: 0.5,
      entering: true,
      props: { ...props, cameraMotion: false },
    }).transform,
    undefined,
  );
}
