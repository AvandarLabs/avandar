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
import type { VideoThemePatch } from "../../videoTheme/videoTheme.types";
import type {
  ContinuityAnchor,
  ContinuityPlan,
} from "../continuitySchema/continuitySchema";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { continuitySchema } =
  await import("../continuitySchema/continuitySchema");
const { ContinuityToken } = await import("./ContinuityToken");
const { VideoThemeScope } =
  await import("../../videoTheme/VideoThemeScope/VideoThemeScope");

/** The read-only SQL panel, measured in a rendered frame. */
const READ_ONLY_PANEL = { x: 247, y: 524.59, width: 1332, height: 240 };
/** The first frame of the 30-frame overlap into the product beat. */
const OVERLAP_START = 210;

type SampledToken = {
  rect: ContinuityAnchor;
  outlineOpacity: number;
  labelOpacity: number;
};

/** Every frame from `from` up to, but not including, `until`. */
function _listFrames({
  from,
  until,
}: Readonly<{ from: number; until: number }>): number[] {
  return Array.from({ length: until - from }, (_, offset) => {
    return from + offset;
  });
}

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
  _listFrames({ from: 219, until: 600 }).forEach((frame) => {
    assert.equal(_sampleToken({ plan, frame }).labelOpacity, 0, `f${frame}`);
  });
});

test("the study's outline sits on the read-only panel at full strength until f252", () => {
  const plan = _parseMorphStudy();
  _listFrames({ from: 238, until: 253 }).forEach((frame) => {
    const { rect, outlineOpacity } = _sampleToken({ plan, frame });
    assert.ok(
      _getSideGap({ first: rect, second: READ_ONLY_PANEL }) <= 2,
      `f${frame}`,
    );
    assert.equal(outlineOpacity, 1, `f${frame}`);
  });
});

test("the study's outline is gone from f257, before the Edit click at f258", () => {
  const plan = _parseMorphStudy();
  _listFrames({ from: 257, until: 600 }).forEach((frame) => {
    assert.equal(_sampleToken({ plan, frame }).outlineOpacity, 0, `f${frame}`);
  });
});

test("the study's outline appears only for the excerpt hold", () => {
  const plan = _parseMorphStudy();
  const excerpt = plan.beats[0].token!.anchor;
  _listFrames({ from: 0, until: 151 }).forEach((frame) => {
    assert.equal(_sampleToken({ plan, frame }).outlineOpacity, 0, `f${frame}`);
  });
  _listFrames({ from: 170, until: OVERLAP_START + 1 }).forEach((frame) => {
    const { rect, outlineOpacity } = _sampleToken({ plan, frame });
    assert.deepEqual(rect, excerpt, `f${frame}`);
    assert.equal(outlineOpacity, 1, `f${frame}`);
  });
});

test("the study's outline surrounds the wide excerpt when camera motion is off", () => {
  const plan = { ..._parseMorphStudy(), cameraMotion: false };
  const { stillAnchor } = plan.beats[0].token!;
  assert.ok(stillAnchor);
  assert.deepEqual(_sampleToken({ plan, frame: 200 }).rect, stillAnchor);
  const landed = _sampleToken({ plan, frame: 245 }).rect;
  assert.ok(_getSideGap({ first: landed, second: READ_ONLY_PANEL }) <= 2);
});

[
  { name: "a 12-frame", frames: 12, speed: undefined },
  { name: "a 44-frame", frames: 44, speed: undefined },
  { name: "a slowed", frames: 30, speed: 0.75 },
  { name: "a hurried", frames: 30, speed: 1.5 },
].forEach(({ name, frames, speed }) => {
  test(`${name} overlap still lands the outline before clearing it on time`, () => {
    const plan = _parseMorphStudy();
    const [editorial, product] = plan.beats;
    const overlap = Math.round(frames / (speed ?? 1));
    product.transition = {
      ...product.transition,
      frames,
      motion: speed === undefined ? undefined : { speed },
    };
    const start = editorial.duration - overlap;
    const landed = _sampleToken({ plan, frame: start + overlap });
    assert.ok(
      _getSideGap({ first: landed.rect, second: READ_ONLY_PANEL }) <= 2,
    );
    assert.equal(landed.outlineOpacity, 1);
    const clearAt = start + product.token!.outlineClearBy!;
    assert.equal(_sampleToken({ plan, frame: clearAt }).outlineOpacity, 0);
    assert.ok(_sampleToken({ plan, frame: clearAt - 1 }).outlineOpacity > 0);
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

test("a theme too slow to land the outline still clears it before the next action", () => {
  const plan = _parseMorphStudy();
  const [editorial, product] = plan.beats;
  product.transition.motion = { speed: 0.25 };
  const start = editorial.duration - 120;
  const clearAt = start + product.token!.outlineClearBy!;
  assert.equal(_sampleToken({ plan, frame: clearAt - 5 }).outlineOpacity, 1);
  assert.equal(_sampleToken({ plan, frame: clearAt }).outlineOpacity, 0);
});

test("seeking backward redraws the same outline", () => {
  const plan = _parseMorphStudy();
  const forward = _listFrames({ from: 200, until: 262 }).map((frame) => {
    return _sampleToken({ plan, frame });
  });
  const backward = _listFrames({ from: 200, until: 262 })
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
