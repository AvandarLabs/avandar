/*
 * The shared object of a morph, sampled from the markup it draws: when its
 * outline and label are visible, and which rectangle it sits on. The clocks
 * and rectangles are the ones the frame-to-interface study promises.
 */
import "../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import morphStudy from "../../../storyboards/explainers/study-frame-to-interface.json";
import modelStudy from "../../../storyboards/explainers/study-model-to-workspace.json";
import spatialStudy from "../../../storyboards/explainers/study-spatial-continuation.json";
import type { VideoThemePatch } from "../../videoTheme/videoTheme.types";
import type {
  ContinuityAnchor,
  ContinuityPlan,
} from "../continuitySchema/continuitySchema";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { continuitySchema } =
  await import("../continuitySchema/continuitySchema");
const { ContinuityToken } = await import("./ContinuityToken");
const { ContinuityTimeline } =
  await import("../ContinuityTimeline/ContinuityTimeline");
const {
  listFrames,
  makeDiagramViewPatch,
  makeHandoffSpeedPatch,
  makePatchedTheme,
  makeThemedMorphStudy,
} = await import("../../__tests__/ContinuityToken.fixtures");
const { makeVideoMotionFromTokens } =
  await import("../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens");
const { VideoThemeScope } =
  await import("../../videoTheme/VideoThemeScope/VideoThemeScope");

/** The read-only SQL panel, measured in a rendered frame. */
const READ_ONLY_PANEL = { x: 247, y: 524.59, width: 1332, height: 240 };
/** The read-only query from SELECT to WHERE, measured in a rendered frame. */
const NATIVE_QUERY = { x: 266, y: 539.59, width: 413.03, height: 81.07 };
/** The excerpt's dataset and filter rows in the wide view. */
const WIDE_ROWS = { x: 418.52, y: 396.23, width: 762.96, height: 82.85 };
/** The same rows after the camera's push, ending where the highlight ends. */
const PUSHED_ROWS = { x: 250.03, y: 507.23, width: 1258.88, height: 136.7 };
/** The first frame of the 30-frame overlap into the product beat. */
const OVERLAP_START = 210;

type SampledToken = {
  rect: ContinuityAnchor;
  outlineOpacity: number;
  labelOpacity: number;
};

function _readStyleNumber({
  style,
  property,
}: Readonly<{ style: string; property: string }>): number {
  const value = new RegExp(`(?:^|;)${property}:([-0-9.e]+)`).exec(style)?.[1];
  assert.ok(value !== undefined, `${property} in ${style}`);
  return Number(value);
}

/** Draws the shared object on one frame and reads back what it paints. */
function _sampleToken({
  plan,
  frame,
  patches = [],
}: Readonly<{
  plan: ContinuityPlan;
  frame: number;
  patches?: readonly VideoThemePatch[];
}>): SampledToken {
  const markup = renderToStaticMarkup(
    createElement(
      VideoThemeScope,
      { patches },
      createElement(ContinuityToken, { plan, frame }),
    ),
  );
  const box = /<div class="continuityToken" style="([^"]*)"/.exec(markup)?.[1];
  const label = /<span style="([^"]*)"/.exec(markup)?.[1];
  assert.ok(box && label, markup);
  const outlineOpacity = _readStyleNumber({ style: box, property: "opacity" });
  return {
    rect: {
      x: _readStyleNumber({ style: box, property: "left" }),
      y: _readStyleNumber({ style: box, property: "top" }),
      width: _readStyleNumber({ style: box, property: "width" }),
      height: _readStyleNumber({ style: box, property: "height" }),
    },
    outlineOpacity,
    labelOpacity:
      outlineOpacity * _readStyleNumber({ style: label, property: "opacity" }),
  };
}

/** The largest distance between matching sides of two rectangles. */
function _getSideGap({
  first,
  second,
}: Readonly<{ first: ContinuityAnchor; second: ContinuityAnchor }>): number {
  return Math.max(
    Math.abs(first.x - second.x),
    Math.abs(first.y - second.y),
    Math.abs(first.x + first.width - second.x - second.width),
    Math.abs(first.y + first.height - second.y - second.height),
  );
}

function _parseMorphStudy(): ContinuityPlan {
  return continuitySchema.parse(structuredClone(morphStudy.shots[0].props));
}

test("the study never paints its object label from the overlap's tenth frame", () => {
  const plan = _parseMorphStudy();
  listFrames({ from: 219, until: 600 }).forEach((frame) => {
    assert.equal(_sampleToken({ plan, frame }).labelOpacity, 0, `f${frame}`);
  });
});

test("the study's outline sits on the read-only panel at full strength until f252", () => {
  const plan = _parseMorphStudy();
  listFrames({ from: 238, until: 253 }).forEach((frame) => {
    const { rect, outlineOpacity } = _sampleToken({ plan, frame });
    assert.ok(
      _getSideGap({ first: rect, second: READ_ONLY_PANEL }) <= 2,
      `f${frame}`,
    );
    assert.equal(outlineOpacity, 1, `f${frame}`);
  });
});

test("the study's outline never crosses the native query it surrounds", () => {
  const plan = _parseMorphStudy();
  listFrames({ from: OVERLAP_START, until: 257 }).forEach((frame) => {
    const { rect } = _sampleToken({ plan, frame });
    assert.ok(
      rect.x < NATIVE_QUERY.x &&
        rect.y < NATIVE_QUERY.y &&
        rect.x + rect.width > NATIVE_QUERY.x + NATIVE_QUERY.width &&
        rect.y + rect.height > NATIVE_QUERY.y + NATIVE_QUERY.height,
      `f${frame} ${JSON.stringify(rect)}`,
    );
  });
});

test("the study's outline is gone from f257, before the Edit click at f258", () => {
  const plan = _parseMorphStudy();
  listFrames({ from: 257, until: 600 }).forEach((frame) => {
    assert.equal(_sampleToken({ plan, frame }).outlineOpacity, 0, `f${frame}`);
  });
});

test("the study's outline appears only for the excerpt hold", () => {
  const plan = _parseMorphStudy();
  listFrames({ from: 0, until: 151 }).forEach((frame) => {
    assert.equal(_sampleToken({ plan, frame }).outlineOpacity, 0, `f${frame}`);
  });
  listFrames({ from: 170, until: OVERLAP_START + 1 }).forEach((frame) => {
    const { rect, outlineOpacity } = _sampleToken({ plan, frame });
    assert.ok(
      _getSideGap({ first: rect, second: PUSHED_ROWS }) <= 0.1,
      `f${frame}`,
    );
    assert.equal(outlineOpacity, 1, `f${frame}`);
  });
});

test("the study's outline surrounds the wide excerpt when camera motion is off", () => {
  const plan = { ..._parseMorphStudy(), cameraMotion: false };
  const { rect } = _sampleToken({ plan, frame: 200 });
  assert.ok(_getSideGap({ first: rect, second: WIDE_ROWS }) <= 0.1);
  const landed = _sampleToken({ plan, frame: 245 }).rect;
  assert.ok(_getSideGap({ first: landed, second: READ_ONLY_PANEL }) <= 2);
});

[
  {
    name: "holds the camera wide",
    view: { zoomMax: 1 },
    expected: WIDE_ROWS,
  },
  {
    name: "limits the push to 1.3",
    view: { zoomMax: 1.3 },
    // The clamped view is centred on (430, 230.77) of the 960 by 600 diagram,
    // which the stage draws at 0.9633 around (800, 481).
    expected: { x: 366.69, y: 457.5, width: 991.85, height: 107.7 },
  },
  {
    name: "holds the camera wide on a lower, smaller diagram",
    view: { zoomMax: 1, graphicTop: 312 },
    // The stage draws the diagram at 0.7633 around (800, 541).
    expected: { x: 497.72, y: 473.83, width: 604.56, height: 65.65 },
  },
  {
    name: "pushes in on a lower, smaller diagram",
    view: { graphicTop: 312 },
    expected: { x: 364.22, y: 561.78, width: 997.52, height: 108.33 },
  },
].forEach(({ name, view, expected }) => {
  test(`the outline stays on the dataset and filter rows under a theme that ${name}`, () => {
    const patch = makeDiagramViewPatch(view);
    const plan = makeThemedMorphStudy(patch);
    [200, OVERLAP_START].forEach((frame) => {
      const { rect } = _sampleToken({ plan, frame, patches: [patch] });
      assert.ok(
        _getSideGap({ first: rect, second: expected }) <= 0.1,
        `f${frame} ${JSON.stringify(rect)}`,
      );
    });
  });
});

[
  { name: "a 12-frame", frames: 12, speed: undefined },
  { name: "a 44-frame", frames: 44, speed: undefined },
  { name: "a slowed", frames: 30, speed: 0.75 },
  { name: "a half-speed", frames: 30, speed: 0.5 },
  { name: "a hurried", frames: 30, speed: 1.5 },
].forEach(({ name, frames, speed }) => {
  test(`${name} overlap lands the outline at full strength before clearing it`, () => {
    const plan = _parseMorphStudy();
    const [editorial, product] = plan.beats;
    const overlap = Math.round(frames / (speed ?? 1));
    product.transition = {
      ...product.transition,
      frames,
      motion: speed === undefined ? undefined : { speed },
    };
    const landedAt = editorial.duration;
    const landed = _sampleToken({ plan, frame: landedAt });
    assert.ok(
      _getSideGap({ first: landed.rect, second: READ_ONLY_PANEL }) <= 2,
    );
    assert.equal(landed.outlineOpacity, 1);
    const stretched = Math.max(0, overlap - frames);
    const clearAt =
      landedAt - overlap + stretched + product.token!.outlineClearBy!;
    assert.ok(_sampleToken({ plan, frame: clearAt - 1 }).outlineOpacity > 0);
    assert.equal(_sampleToken({ plan, frame: clearAt }).outlineOpacity, 0);
  });
});

[0.25, 0.5].forEach((speed) => {
  test(`a theme that plays the handoff at ${speed} speed lands the outline before clearing it`, () => {
    const patch = makeHandoffSpeedPatch(speed);
    const plan = makeThemedMorphStudy(patch);
    const [{ end: landedAt }] = ContinuityTimeline.getContinuityTimeline(
      plan.beats,
    );
    const sample = (frame: number) => {
      return _sampleToken({ plan, frame, patches: [patch] }).outlineOpacity;
    };
    assert.equal(sample(landedAt), 1);
    assert.ok(sample(landedAt + 16) > 0);
    assert.equal(sample(landedAt + 17), 0);
  });
});

test("the slowest theme tempo keeps the outline's landing and clear frames", () => {
  const plan = _parseMorphStudy();
  const patches: VideoThemePatch[] = [
    { other: { video: { atomic: { tempo: { md: 0.8 } } } } },
  ];
  const sample = (frame: number) => {
    return _sampleToken({ plan, frame, patches }).outlineOpacity;
  };
  assert.equal(sample(OVERLAP_START), 1);
  assert.equal(sample(240), 1);
  assert.equal(sample(257), 0);
});

test("an object still appearing at the handoff finishes the same fade in the next beat", () => {
  const sampleFade = (appearBefore: number) => {
    const plan = _parseMorphStudy();
    plan.beats[0].token!.appearBefore = appearBefore;
    const from = OVERLAP_START - appearBefore;
    return listFrames({ from, until: from + 30 }).map((frame) => {
      return _sampleToken({ plan, frame }).outlineOpacity;
    });
  };
  const unbroken = sampleFade(40);
  assert.equal(unbroken[0], 0);
  assert.equal(unbroken.at(-1), 1);
  [1, 5, 12].forEach((appearBefore) => {
    assert.deepEqual(sampleFade(appearBefore), unbroken, `${appearBefore}`);
  });
});

test("an outline or label cleared in one beat stays cleared when the next carries it", () => {
  const plan = _parseMorphStudy();
  const [editorial, product] = plan.beats;
  Object.assign(editorial.token!, {
    appearBefore: undefined,
    outlineClearBy: 150,
  });
  listFrames({ from: 150, until: 260 }).forEach((frame) => {
    assert.equal(_sampleToken({ plan, frame }).outlineOpacity, 0, `f${frame}`);
  });
  Object.assign(editorial.token!, {
    appearance: "label",
    outlineClearBy: undefined,
    labelFadeOutBy: 150,
  });
  product.token!.labelFadeOutBy = undefined;
  assert.equal(_sampleToken({ plan, frame: 100 }).labelOpacity, 1);
  listFrames({ from: 150, until: 260 }).forEach((frame) => {
    assert.equal(_sampleToken({ plan, frame }).labelOpacity, 0, `f${frame}`);
  });
});

test("a label that carries its box clears both on their cutoff", () => {
  const plan = continuitySchema.parse(
    structuredClone(spatialStudy.shots[0].props),
  );
  const sample = (frame: number) => {
    return _sampleToken({ plan, frame });
  };
  const { outlineOpacity, labelOpacity } = sample(180);
  assert.deepEqual([outlineOpacity, labelOpacity], [1, 1]);
  assert.ok(sample(193).outlineOpacity > 0);
  listFrames({ from: 195, until: 216 }).forEach((frame) => {
    const cleared = sample(frame);
    assert.equal(cleared.outlineOpacity, 0, `f${frame}`);
    assert.equal(cleared.labelOpacity, 0, `f${frame}`);
  });
  // With its words' cutoff alone, the box would stay behind empty.
  plan.beats[0].token!.outlineClearBy = undefined;
  assert.equal(sample(195).labelOpacity, 0);
  assert.equal(sample(195).outlineOpacity, 1);
});

test("a label leaves on the theme's departure curve and is gone by its cutoff", () => {
  const plan = _parseMorphStudy();
  Object.assign(plan.beats[0].token!, {
    appearance: "label",
    appearBefore: undefined,
    labelFadeOutBy: 100,
  });
  const patches: VideoThemePatch[] = [
    {},
    {
      other: {
        video: {
          semantic: {
            motion: {
              depart: {
                duration: "$atomic.duration.ml",
                easing: "$atomic.easing.out",
              },
            },
          },
        },
      },
    },
  ];
  const fades = patches.map((patch) => {
    const motion = makeVideoMotionFromTokens(
      makePatchedTheme(patch).semantic.motion,
    );
    const { duration, easing } = motion.depart;
    return listFrames({ from: 70, until: 102 }).map((frame) => {
      const { labelOpacity } = _sampleToken({ plan, frame, patches: [patch] });
      const departed = motion.ramp(frame, 100 - duration, duration, easing);
      assert.ok(Math.abs(labelOpacity - (1 - departed)) < 1e-6, `f${frame}`);
      return labelOpacity;
    });
  });
  assert.notDeepEqual(fades[0], fades[1]);
});

test("seeking backward redraws the same outline", () => {
  const plan = _parseMorphStudy();
  const forward = listFrames({ from: 200, until: 262 }).map((frame) => {
    return _sampleToken({ plan, frame });
  });
  const backward = listFrames({ from: 200, until: 262 })
    .reverse()
    .map((frame) => {
      return _sampleToken({ plan, frame });
    })
    .reverse();
  assert.deepEqual(backward, forward);
});

test("an object without presentation options keeps the shared fade clocks", () => {
  const plan = continuitySchema.parse(
    structuredClone(modelStudy.shots[0].props),
  );
  const start = plan.beats[0].duration - plan.beats[1].transition.frames;
  assert.equal(_sampleToken({ plan, frame: 12 }).outlineOpacity, 0);
  assert.equal(_sampleToken({ plan, frame: 30 }).labelOpacity, 1);
  const midTravel = _sampleToken({ plan, frame: start + 9 });
  assert.ok(midTravel.labelOpacity > 0 && midTravel.labelOpacity < 1);
  assert.equal(_sampleToken({ plan, frame: start + 60 }).outlineOpacity, 1);
  assert.equal(_sampleToken({ plan, frame: start + 80 }).outlineOpacity, 0);
});
