/*
 * The two opt-in shapes of a scene boundary: a wipe that hides its seam behind
 * an opaque band, and an aperture that pauses around one subject. Both are
 * read the way a film plays them, from the transition's own timing.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { makePatchedTheme } from "../../continuity/ContinuityToken/ContinuityToken.fixtures";
import { makeSceneTransitionSpecFromProps } from "../makeSceneTransitionSpecFromProps";
import { MotionSettings } from "../MotionSettings/MotionSettings";
import {
  getSceneTransitionStyle,
  getWipeBandBounds,
} from "../sceneTransitionStyleHelpers";
import type { MotionSettingsTheme } from "../MotionSettings/MotionSettings";
import type { SceneTransitionProps } from "../sceneTransitionStyleHelpers";

type Boundary = {
  input: SceneTransitionProps & { durationInFrames: number };
  theme?: MotionSettingsTheme;
};
const BAND = { width: 240 };
const DWELL = { radius: 230, from: 0.25, until: 0.6 };
const OPEN_RADIUS = Math.hypot(1600, 840) * 1.05;

function _makeCurveTheme(
  easing: readonly [number, number, number, number],
): MotionSettingsTheme {
  return MotionSettings.makeMotionSettingsThemeFromVideoTheme({
    theme: makePatchedTheme({
      other: {
        video: { semantic: { motion: { travel: { easing: [...easing] } } } },
      },
    }),
  });
}
/** The curves a boundary has to survive, by name. */
const THEMES: ReadonlyArray<{ name: string; theme?: MotionSettingsTheme }> = [
  { name: "classic" },
  {
    name: "a curve that runs back",
    theme: _makeCurveTheme([0.25, 2, 0.75, -1]),
  },
  {
    name: "a curve that overshoots",
    theme: _makeCurveTheme([0.34, 1.56, 0.64, 1]),
  },
];

/** Both layers' styles and the progress on every quarter frame. */
function _sampleBoundary(options: Readonly<Boundary>) {
  const { timing, presentation } = makeSceneTransitionSpecFromProps(options);
  const duration = timing.getDurationInFrames({ fps: 30 });
  return Array.from({ length: duration * 4 + 1 }, (_, quarter) => {
    const progress = timing.getProgress({ frame: quarter / 4, fps: 30 });
    const [style, outgoing] = [true, false].map((entering) => {
      return getSceneTransitionStyle({
        ...{ progress, entering },
        props: presentation.props,
        theme: options.theme,
      });
    });
    return { frame: quarter / 4, progress, style, outgoing };
  });
}

/** Where a wipe's incoming picture ends, in stage pixels from the left. */
function _getSeam(clipPath: unknown): number {
  const [, right] =
    /^inset\(0 ([-\d.e]+)px 0 0\)$/.exec(String(clipPath)) ?? [];
  assert.ok(right, String(clipPath));
  return 1600 - Number(right);
}

/** Where a wipe's outgoing picture starts, in stage pixels from the left. */
function _getOutgoingSeam(clipPath: unknown): number {
  const [, left] = /^inset\(0 0 0 ([-\d.e]+)px\)$/.exec(String(clipPath)) ?? [];
  assert.ok(left, String(clipPath));
  return Number(left);
}

function _getRadius(clipPath: unknown): number {
  const [, radius] = /^circle\(([-\d.e]+)px at/.exec(String(clipPath)) ?? [];
  assert.ok(radius, String(clipPath));
  return Number(radius);
}

type Samples = ReturnType<typeof _sampleBoundary>;

/** A band that only moves forward and always has the seam under it. */
function _assertBandCoversSeam(samples: Samples): void {
  samples.reduce((previous, { frame, progress, style, outgoing }) => {
    const band = getWipeBandBounds({ progress, band: BAND, width: 1600 });
    const seam = _getSeam(style.clipPath);
    assert.ok(band.left >= previous, `turned back at f${frame}`);
    assert.ok(Math.abs(band.right - band.left - BAND.width) < 1e-9);
    // At least a pixel on each side holds the antialiased edge.
    if (seam > 0 && seam < 1600) {
      assert.ok(band.left <= seam - 1 && band.right >= seam + 1, `f${frame}`);
    }
    // Each picture ends on the seam, so neither shows through the other.
    assert.ok(Math.abs(_getOutgoingSeam(outgoing.clipPath) - seam) < 1e-6);
    // Nothing the band has passed is still the outgoing picture.
    assert.ok(seam >= Math.min(1600, Math.max(0, band.left)), `f${frame}`);
    return band.left;
  }, -Infinity);
}

/** An aperture that only grows, and stands still for its whole pause. */
function _assertAperturePauses({
  samples,
  frames,
}: Readonly<{ samples: Samples; frames: number }>): void {
  samples.reduce((previous, { frame, style }) => {
    const radius = _getRadius(style.clipPath);
    const elapsed = frame / frames;
    assert.ok(radius >= previous - 1e-9, `shrank at f${frame}`);
    if (elapsed >= DWELL.from && elapsed <= DWELL.until) {
      assert.ok(Math.abs(radius - DWELL.radius) < 1e-6, `f${frame}: ${radius}`);
    }
    return radius;
  }, 0);
  assert.equal(_getRadius(samples[0].style.clipPath), 0);
  const opened = _getRadius(samples.at(-1)!.style.clipPath);
  assert.ok(Math.abs(opened - OPEN_RADIUS) < 1e-6);
}

THEMES.forEach(({ name, theme }) => {
  [6, 12, 24, 36, 48].forEach((frames) => {
    const label = `${frames} frames under ${name}`;
    test(`a band covers the wipe's seam and never turns back: ${label}`, () => {
      _assertBandCoversSeam(
        _sampleBoundary({
          input: { kind: "wipe", band: BAND, durationInFrames: frames },
          theme,
        }),
      );
    });

    test(`an aperture grows, pauses at its radius and opens: ${label}`, () => {
      const samples = _sampleBoundary({
        input: { kind: "aperture", dwell: DWELL, durationInFrames: frames },
        theme,
      });
      _assertAperturePauses({ samples, frames });
    });
  });
});

test("a band starts and ends completely outside the stage", () => {
  const start = getWipeBandBounds({ progress: 0, band: BAND, width: 1600 });
  const end = getWipeBandBounds({ progress: 1, band: BAND, width: 1600 });
  assert.deepEqual([start.left, start.right], [-240, 0]);
  assert.deepEqual([end.left, end.right], [1600, 1840]);
});

test("a pause wider than the opening holds the open radius", () => {
  const samples = _sampleBoundary({
    input: {
      kind: "aperture",
      dwell: { ...DWELL, radius: 5000 },
      durationInFrames: 24,
    },
  });
  samples.forEach(({ frame, style }) => {
    assert.ok(_getRadius(style.clipPath) <= OPEN_RADIUS + 1e-6, `f${frame}`);
  });
});

test("without the options a wipe and an aperture keep their picture on every frame", () => {
  THEMES.forEach(({ name, theme }) => {
    const easing = MotionSettings.getMotionEasing({ theme });
    const input = { durationInFrames: 24, origin: { x: 800, y: 480 } };
    _sampleBoundary({ input: { ...input, kind: "wipe" }, theme }).forEach(
      ({ frame, style }) => {
        assert.equal(
          style.clipPath,
          `inset(0 ${(1 - easing(frame / 24)) * 100}% 0 0)`,
          `${name} f${frame}`,
        );
      },
    );
    _sampleBoundary({ input: { ...input, kind: "aperture" }, theme }).forEach(
      ({ frame, style }) => {
        assert.equal(
          style.clipPath,
          `circle(${easing(frame / 24) * Math.hypot(1600, 840) * 1.05}px at 800px 480px)`,
          `${name} f${frame}`,
        );
      },
    );
  });
});

test("without camera motion a band and a pause leave the plain dissolve", () => {
  const dissolve = _sampleBoundary({
    input: { kind: "dissolve", durationInFrames: 24, cameraMotion: false },
  });
  const boundaries: Array<Boundary["input"]> = [
    { kind: "wipe", band: BAND, durationInFrames: 24, cameraMotion: false },
    {
      kind: "aperture",
      dwell: DWELL,
      durationInFrames: 24,
      cameraMotion: false,
    },
  ];
  boundaries.forEach((input) => {
    assert.deepEqual(_sampleBoundary({ input }), dissolve, input.kind);
  });
});
