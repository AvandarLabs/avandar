/*
 * When a beat's words come and go inside an overlap, and which words fade with
 * them: a diagram's labels alone, or everything a product or a thesis shows.
 */
import "../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PLAIN_DISSOLVE } from "../continuitySchema/plainDissolve.fixtures";
import { getBeatInk, getInkStrength } from "./getBeatInk";
import type { VideoThemePatch } from "../../videoTheme/videoTheme.types";
import type { ContinuityPlan } from "../continuitySchema/continuitySchema";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { continuitySchema } =
  await import("../continuitySchema/continuitySchema");
const { BeatWords } = await import("./BeatWords");
const { VideoThemeScope } =
  await import("../../videoTheme/VideoThemeScope/VideoThemeScope");

type Curve = (progress: number) => number;

/** Two diagrams, joined by a dissolve with some options of its own. */
function _makePlan(transition: object = {}): ContinuityPlan {
  const [first, second] = PLAIN_DISSOLVE.beats;
  return continuitySchema.parse({
    ...PLAIN_DISSOLVE,
    beats: [
      first,
      { ...second, transition: { ...second.transition, ...transition } },
    ],
  });
}

const INK = { outBy: 0.6, inFrom: 0.625 };

test("words keep to their layer in a plan that sets no ink", () => {
  const plan = _makePlan();
  [0, 1].forEach((index) => {
    assert.equal(getBeatInk({ plan, index }), undefined);
  });
});

[
  { name: "as authored", change: {}, exit: [216, 230], entrance: [15, 24] },
  {
    name: "36 frames long",
    change: { frames: 36 },
    exit: [204, 226],
    entrance: [23, 36],
  },
  {
    name: "at double speed",
    change: { motion: { speed: 2 } },
    exit: [228, 235],
    entrance: [8, 12],
  },
].forEach(({ name, change, exit, entrance }) => {
  test(`the cues of the words follow an overlap ${name}`, () => {
    const plan = _makePlan({ ink: INK, ...change });
    assert.deepEqual(getBeatInk({ plan, index: 0 }), {
      entrance: undefined,
      exit: { from: exit[0], to: exit[1] },
    });
    assert.deepEqual(getBeatInk({ plan, index: 1 }), {
      entrance: { from: entrance[0], to: entrance[1] },
      exit: undefined,
    });
  });
});

/** Curves a theme may name that turn back or pass their end. */
const CURVES: ReadonlyArray<{ name: string; easing: Curve }> = [
  {
    name: "even",
    easing: (progress) => {
      return progress;
    },
  },
  {
    name: "anticipating",
    easing: (progress) => {
      return progress - 0.5 * Math.sin(progress * Math.PI * 2);
    },
  },
  {
    name: "overshooting",
    easing: (progress) => {
      return progress + 0.8 * Math.sin(progress * Math.PI);
    },
  },
];

CURVES.forEach(({ name, easing }) => {
  [1, 9, 60].forEach((duration) => {
    test(`words stay within their cues, ${name}, ${duration} frames`, () => {
      const motion = {
        reveal: { duration, easing },
        depart: { duration, easing },
      };
      const read = (frame: number) => {
        return getInkStrength({
          frame,
          motion,
          ink: { entrance: { from: 15, to: 24 }, exit: { from: 216, to: 230 } },
        });
      };
      const frames = Array.from({ length: 961 }, (_, step) => {
        return step / 4;
      });
      frames.reduce((before, frame) => {
        const strength = read(frame);
        assert.ok(strength >= 0 && strength <= 1, `f${frame}: ${strength}`);
        if (frame <= 15 || frame >= 230) {
          assert.equal(strength, 0, `f${frame}`);
        }
        if (frame >= 24 && frame <= 216) {
          assert.equal(strength, 1, `f${frame}`);
        }
        const isLeaving = frame > 216;
        assert.ok(
          isLeaving ? strength <= before : strength >= before,
          `f${frame}: ${strength} after ${before}`,
        );
        return strength;
      }, 0);
      assert.ok(read(15.25) > 0, "the first words miss their cue");
    });
  });
});

/** The element around some words on a frame, in classic or a patched theme. */
function _drawWords({
  words,
  frame,
  hasInk = true,
  patches = [],
}: Readonly<{
  words: "labels" | "everything";
  frame: number;
  hasInk?: boolean;
  patches?: readonly VideoThemePatch[];
}>): string {
  return renderToStaticMarkup(
    createElement(
      VideoThemeScope,
      { patches },
      createElement(BeatWords, {
        words,
        frame,
        ink: hasInk ? { entrance: { from: 15, to: 24 } } : undefined,
        children: createElement("p", null, "word"),
      }),
    ),
  );
}

test("a diagram fades its labels alone, and any other beat as a whole", () => {
  assert.match(
    _drawWords({ words: "labels", frame: 18 }),
    /class="continuityBeatViewLabels"/,
  );
  assert.match(
    _drawWords({ words: "everything", frame: 18 }),
    /class="continuityBeatViewWords"/,
  );
  const styles = readFileSync(
    new URL("./ContinuityBeatView.module.css", import.meta.url),
    "utf8",
  );
  assert.match(
    styles,
    /\.continuityBeatViewLabels text \{\s*filter: opacity\(var\(--continuity-beat-ink\)\);/,
  );
  assert.match(
    styles,
    /\.continuityBeatViewWords \{\s*opacity: var\(--continuity-beat-ink\);/,
  );
});

test("words are wrapped in one element before, during and after their fade", () => {
  [0, 18, 24, 200].forEach((frame) => {
    assert.match(
      _drawWords({ words: "everything", frame }),
      /<div [^>]*data-beat-words="everything"[^>]*><p>word<\/p><\/div>/,
    );
  });
  assert.doesNotMatch(
    _drawWords({ words: "everything", frame: 24 }),
    /continuityBeatViewWords/,
  );
  assert.doesNotMatch(
    _drawWords({ words: "everything", frame: 18, hasInk: false }),
    /data-beat-words/,
  );
});

test("a theme without any motion still changes the words on their cue", () => {
  const still: VideoThemePatch = {
    other: { video: { semantic: { motion: { tempo: 0 } } } },
  };
  const read = (frame: number) => {
    const markup = _drawWords({
      words: "everything",
      frame,
      patches: [still],
    });
    return Number(/--continuity-beat-ink:([\d.]+)/.exec(markup)![1]);
  };
  assert.equal(read(14), 0);
  assert.equal(read(24), 1);
});
