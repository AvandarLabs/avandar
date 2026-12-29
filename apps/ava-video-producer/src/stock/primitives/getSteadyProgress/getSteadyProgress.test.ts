import assert from "node:assert/strict";
import test from "node:test";
import { makeVideoThemeSourceFromStockThemeExtreme } from "../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { Motion } from "../../../motion";
import { makeResolvedVideoThemeFromSource } from "../../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { makeVideoMotionFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import { getForwardProgress } from "../getForwardProgress/getForwardProgress";
import { getSteadyProgress } from "./getSteadyProgress";

const LEG = { from: 35, to: 60 };
/** Curves that only ever rise. */
const RISING = {
  "keeps an even pace": (progress: number) => {
    return progress;
  },
  "eases in": Motion.bezier({ x1: 0.42, y1: 0, x2: 1, y2: 1 }),
  "eases in and out": Motion.bezier({ x1: 0.45, y1: 0, x2: 0.55, y2: 1 }),
  "arrives slowly": Motion.bezier({ x1: 0.16, y1: 1, x2: 0.3, y2: 1 }),
};
/** Curves that at some point lose ground. */
const TURNING = {
  "backs off first": Motion.bezier({ x1: 0.25, y1: -1, x2: 0.75, y2: 1 }),
  "backs off and overshoots": Motion.bezier({
    x1: 0.25,
    y1: -1,
    x2: 0.75,
    y2: 2,
  }),
  "runs back on the way": Motion.bezier({
    x1: 0.25,
    y1: 2,
    x2: 0.75,
    y2: -1,
  }),
  overshoots: Motion.bezier({ x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 }),
  "turns twice at the ends": Motion.bezier({ x1: 1, y1: 2, x2: 0, y2: -1 }),
};

/** Every hundredth of a frame, from before the leg until after it. */
function _getProgress(
  easing: (progress: number) => number,
): Array<{ frame: number; value: number }> {
  return Array.from({ length: 2701 }, (_, index) => {
    const frame = 34 + index / 100;
    return { frame, value: getSteadyProgress({ ...LEG, frame, easing }) };
  });
}

Object.entries(RISING).forEach(([name, easing]) => {
  test(`a curve that ${name} gives plain eased progress`, () => {
    _getProgress(easing).forEach(({ frame, value }) => {
      assert.equal(value, getForwardProgress({ ...LEG, frame, easing }));
      if (Number.isInteger(frame) && frame >= 35 && frame <= 60) {
        const plain = easing((frame - 35) / 25);
        assert.ok(Math.abs(value - plain) < 1e-9, `f${frame}: ${value}`);
      }
    });
  });
});

["classic", "avandar", "figtree-studio", "inter-studio"].forEach((themeId) => {
  test(`every step of ${themeId} keeps its own progress`, () => {
    const source = makeVideoThemeSourceFromStockThemeExtreme({
      extreme: { name: themeId, themeId, patches: [] },
      presetId: "interpreted-case-dialogue",
    });
    const { semantic } = makeResolvedVideoThemeFromSource(source);
    const { travel, entrance, depart, reveal } = makeVideoMotionFromTokens(
      semantic.motion,
    );
    [travel, entrance, depart, reveal].forEach(({ easing }) => {
      _getProgress(easing).forEach(({ frame, value }) => {
        assert.equal(value, getForwardProgress({ ...LEG, frame, easing }));
      });
    });
  });
});

Object.entries({ ...RISING, ...TURNING }).forEach(([name, easing]) => {
  test(`a curve that ${name} moves on every frame from the first to the last`, () => {
    const progress = _getProgress(easing);
    progress.forEach(({ frame, value }, index) => {
      if (frame <= LEG.from) {
        assert.equal(value, 0, `f${frame}`);
      } else if (frame >= LEG.to) {
        assert.equal(value, 1, `f${frame}`);
      } else {
        assert.ok(value > progress[index - 1].value, `still at f${frame}`);
        assert.ok(value < 1, `lands at f${frame}`);
      }
    });
  });
});

Object.entries(TURNING).forEach(([name, easing]) => {
  test(`a curve that ${name} never slows down to a standstill on the way`, () => {
    const at = (frame: number): number => {
      return getSteadyProgress({ ...LEG, frame, easing });
    };
    assert.ok(at(37) >= 0.04, `${at(37)} two frames after the cue`);
    Array.from({ length: 22 }, (_, index) => {
      return LEG.from + index;
    }).forEach((frame) => {
      const gain = at(frame + 3) - at(frame);
      // A tenth of what an even pace would gain.
      assert.ok(gain >= 0.012, `${gain} from f${frame}`);
    });
  });
});

test("a move without any time is over right after its cue", () => {
  const easing = TURNING["backs off first"];
  const [before, after] = [35, 35.25].map((frame) => {
    return getSteadyProgress({ frame, from: 35, to: 35, easing });
  });
  assert.deepEqual([before, after], [0, 1]);
});

test("the same curve is only read once, however many frames ask for it", () => {
  let numReads = 0;
  const easing = (progress: number): number => {
    numReads += 1;
    return progress;
  };
  getSteadyProgress({ ...LEG, frame: 47, easing });
  const numReadsForOneFrame = numReads;
  _getProgress(easing);
  assert.equal(numReads, numReadsForOneFrame);
});
