/*
 * What a morph study leaves on screen around its product beat: the outgoing
 * title, the evidence badges, and the fixture clocks they must stay clear of.
 * Native control rectangles were measured in rendered frames.
 */
import "../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import morphStudy from "../../../storyboards/explainers/study-frame-to-interface.json";
import modelStudy from "../../../storyboards/explainers/study-model-to-workspace.json";
import targets from "../../avandar/cursor-targets.json";
import { ContinuityTimeline } from "../ContinuityTimeline/ContinuityTimeline";
import type { VideoThemePatch } from "../../videoTheme/videoTheme.types";
import type {
  ContinuityAnchor,
  ContinuityPlan,
} from "../continuitySchema/continuitySchema";
// Loaded after the hooks register, so every renderer gets the test Remotion.
const { continuitySchema } =
  await import("../continuitySchema/continuitySchema");
const { storyboardSchema, StoryboardTimeline } =
  await import("../../storyboard/schema/schema");
const { MotionSettings } =
  await import("../../motion-components/MotionSettings/MotionSettings");
const { getSceneTransitionStyle } =
  await import("../../motion-components/getSceneTransitionStyle");
const {
  listFrames,
  makeDiagramViewPatch,
  makeHandoffSpeedPatch,
  makePatchedTheme,
  makeThemedMorphStudy,
} = await import("../ContinuityToken/ContinuityToken.fixtures");
const { ContinuityScene } = await import("./ContinuityScene");
const { getContinuityBeatTransition } =
  await import("./getContinuityBeatTransition");
const { VideoThemeScope } =
  await import("../../videoTheme/VideoThemeScope/VideoThemeScope");

/** Native controls and product copy the badges must never cover. */
const NATIVE_REGIONS = {
  "Re-run query": { x: 1368.91, y: 750.59, width: 120.45, height: 36 },
  Cancel: { x: 1497.36, y: 750.59, width: 81.64, height: 36 },
  "Edit query": { x: 1493.45, y: 772.59, width: 85.55, height: 30 },
  "product footer": { x: 240, y: 814.41, width: 425.66, height: 14 },
} satisfies Record<string, ContinuityAnchor>;
/** The read-only query's lines, measured in a rendered frame. */
const NATIVE_QUERY_LINES = {
  "SELECT case_id": { x: 266, y: 539.59, width: 354.02, height: 16 },
  report_date: { x: 266, y: 561.28, width: 413.03, height: 16 },
  FROM: { x: 266, y: 582.97, width: 199.81, height: 17.39 },
  WHERE: { x: 266, y: 604.66, width: 278.19, height: 16 },
} satisfies Record<string, ContinuityAnchor>;
/** The excerpt's lines as the morph starts, measured in a rendered frame. */
const EXCERPT_LINES = {
  comment: { x: 345.4, y: 442.67, width: 700.89, height: 38 },
  dataset: { x: 345.4, y: 515.79, width: 640.83, height: 38 },
  filter: { x: 345.4, y: 588.9, width: 660.84, height: 38 },
} satisfies Record<string, ContinuityAnchor>;
/** Fixture frames the query mode skips from the full Explorer timeline. */
const QUERY_MODE_OFFSET = 290;

type SceneFrame = {
  plan: ContinuityPlan;
  frame: number;
  patches?: readonly VideoThemePatch[];
};

function _renderScene({
  plan,
  frame,
  patches = [],
}: Readonly<SceneFrame>): string {
  Object.assign(globalThis, { __testFrame: frame });
  return renderToStaticMarkup(
    createElement(
      VideoThemeScope,
      { patches },
      createElement(ContinuityScene, {
        plan,
        frame,
        productScene: (props) => {
          return createElement("div", {
            "data-product-frame": props.frame,
            "data-native-input": props.nativeInput,
          });
        },
      }),
    ),
  );
}

/** The outgoing title's opacity, or 0 once the beat no longer draws it. */
function _getTitleOpacity({ plan, frame }: Readonly<SceneFrame>): number {
  const markup = _renderScene({ plan, frame });
  const style =
    /<header class="continuityBeatViewHeading" style="([^"]*)"/.exec(
      markup,
    )?.[1];
  return style === undefined
    ? 0
    : Number(/(?:^|;)opacity:([-0-9.e]+)/.exec(style)?.[1] ?? 1);
}

function _isOverlapping({
  first,
  second,
}: Readonly<{ first: ContinuityAnchor; second: ContinuityAnchor }>): boolean {
  return (
    first.x < second.x + second.width &&
    second.x < first.x + first.width &&
    first.y < second.y + second.height &&
    second.y < first.y + first.height
  );
}

function _isInside({
  inner,
  outer,
}: Readonly<{ inner: ContinuityAnchor; outer: ContinuityAnchor }>): boolean {
  return (
    outer.x <= inner.x &&
    outer.y <= inner.y &&
    outer.x + outer.width >= inner.x + inner.width &&
    outer.y + outer.height >= inner.y + inner.height
  );
}

function _parseStudy(study: typeof morphStudy | typeof modelStudy) {
  return continuitySchema.parse(structuredClone(study.shots[0].props));
}

test("the study's title is gone on every frame native content paints over it", () => {
  const plan = _parseStudy(morphStudy);
  assert.equal(_getTitleOpacity({ plan, frame: 150 }), 1);
  listFrames({ from: 210, until: 240 }).forEach((frame) => {
    assert.equal(_getTitleOpacity({ plan, frame }), 0, `f${frame}`);
  });
});

[
  { name: "a 60-frame", frames: 60, speed: undefined },
  { name: "a 12-frame", frames: 12, speed: undefined },
  { name: "a half-speed", frames: 30, speed: 0.5 },
].forEach(({ name, frames, speed }) => {
  test(`${name} overlap moves the title's exit ahead of its first frame`, () => {
    const plan = _parseStudy(morphStudy);
    const [editorial, product] = plan.beats;
    product.transition = {
      ...product.transition,
      frames,
      motion: speed === undefined ? undefined : { speed },
    };
    const clearAt =
      editorial.duration -
      Math.round(frames / (speed ?? 1)) -
      editorial.titleClearBefore!;
    assert.equal(_getTitleOpacity({ plan, frame: clearAt }), 0);
    assert.ok(_getTitleOpacity({ plan, frame: clearAt - 1 }) > 0);
  });
});

test("a title without a clearance stays until its beat ends", () => {
  const plan = _parseStudy(modelStudy);
  assert.equal(
    _getTitleOpacity({ plan, frame: plan.beats[0].duration - 1 }),
    1,
  );
});

test("the study's evidence rail is clear of every native control and the footer", () => {
  const { evidenceRail } = _parseStudy(morphStudy);
  assert.ok(evidenceRail);
  Object.entries(NATIVE_REGIONS).forEach(([name, region]) => {
    assert.equal(
      _isOverlapping({ first: evidenceRail, second: region }),
      false,
      name,
    );
  });
});

test("the badges are laid out inside the authored evidence rail", () => {
  const evidenceRail = { x: 300, y: 12, width: 900, height: 40 };
  const markup = _renderScene({
    plan: { ..._parseStudy(modelStudy), evidenceRail },
    frame: 300,
  });
  assert.ok(
    markup.includes(
      'continuitySceneStatusRail" style="height:40px;left:300px;top:12px;width:900px"',
    ),
  );
});

test("the badges keep the shared bottom row when no rail is authored", () => {
  const markup = _renderScene({
    plan: _parseStudy(modelStudy),
    frame: 300,
  });
  assert.ok(
    markup.includes('<div class="continuitySceneStatusEvidence"><span'),
  );
});

test("the study keeps its length, beat starts and caption intervals", () => {
  const storyboard = storyboardSchema.parse(structuredClone(morphStudy));
  const plan = _parseStudy(morphStudy);
  assert.equal(storyboard.id, "frame-to-interface");
  assert.equal(StoryboardTimeline.durationInFrames(storyboard), 600);
  assert.deepEqual(ContinuityTimeline.getContinuityTimeline(plan.beats), [
    { start: 0, end: 240 },
    { start: 210, end: 600 },
  ]);
  assert.deepEqual(
    StoryboardTimeline.absoluteCues(storyboard).map((cue) => {
      return [cue.startFrame, cue.endFrame];
    }),
    [
      [15, 205],
      [255, 565],
    ],
  );
});

/** The film frame on which the scene first draws a pointer's fixture frame. */
function _findClickFrame({
  plan,
  target,
  patches,
}: Readonly<Omit<SceneFrame, "frame"> & { target: string }>): number {
  const click = targets.explorer.find(propEq("target", target));
  assert.ok(click, target);
  const drawn = `data-product-frame="${click.frame - QUERY_MODE_OFFSET}"`;
  const timeline = ContinuityTimeline.getContinuityTimeline(plan.beats);
  const frame = listFrames({ from: 0, until: timeline.at(-1)!.end }).find(
    (candidate) => {
      return _renderScene({ plan, frame: candidate, patches }).includes(drawn);
    },
  );
  assert.ok(frame !== undefined, `${target} never plays`);
  return frame;
}

/** The shared object's opacity as the scene draws it. */
function _getOutlineOpacity(options: Readonly<SceneFrame>): number {
  const style = /<div class="continuityToken" style="([^"]*)"/.exec(
    _renderScene(options),
  )?.[1];
  assert.ok(style, `f${options.frame}`);
  return Number(/(?:^|;)opacity:([-0-9.e]+)/.exec(style)?.[1]);
}

test("the Edit click plays on f258 and the Re-run click on f484", () => {
  const plan = _parseStudy(morphStudy);
  assert.equal(_findClickFrame({ plan, target: "explorer-edit-query" }), 258);
  assert.equal(_findClickFrame({ plan, target: "explorer-run-query" }), 484);
});

test("only a segment that asks for native input passes it to the product", () => {
  assert.match(
    _renderScene({ plan: _parseStudy(morphStudy), frame: 400 }),
    /data-native-input="true"/,
  );
  assert.doesNotMatch(
    _renderScene({ plan: _parseStudy(modelStudy), frame: 400 }),
    /data-native-input/,
  );
});

[0.25, 0.5, 1, 2].forEach((speed) => {
  test(`at ${speed} speed the outline lands, then clears, then Edit is clicked`, () => {
    const patches = [makeHandoffSpeedPatch(speed)];
    const plan = makeThemedMorphStudy(patches[0]);
    const [{ end: landedAt }] = ContinuityTimeline.getContinuityTimeline(
      plan.beats,
    );
    const editAt = _findClickFrame({
      plan,
      target: "explorer-edit-query",
      patches,
    });
    assert.ok(landedAt < editAt, `lands f${landedAt}, Edit f${editAt}`);
    assert.equal(_getOutlineOpacity({ plan, frame: landedAt, patches }), 1);
    assert.equal(_getOutlineOpacity({ plan, frame: editAt - 1, patches }), 0);
  });
});

/** The stage bounds the study's morph uncovers, at its start by default. */
function _getMorphPort({
  patch,
  progress = 0,
}: Readonly<{ patch: VideoThemePatch; progress?: number }>): ContinuityAnchor {
  const plan = makeThemedMorphStudy(patch);
  const theme = makePatchedTheme(patch);
  const { presentation } = getContinuityBeatTransition({
    beat: plan.beats[1],
    index: 1,
    plan,
    settings: MotionSettings.makeMotionSettingsThemeFromVideoTheme({ theme }),
    morph: theme.components.Morph,
    aperture: theme.components.Aperture,
    graphicInset: theme.semantic.layout.stage.graphicInset,
  });
  const { clipPath } = getSceneTransitionStyle({
    progress,
    entering: true,
    props: presentation.props,
  });
  const [top, right, bottom, left] = String(clipPath)
    .match(/[\d.]+(?=px)/g)!
    .map(Number);
  return {
    x: left,
    y: top,
    width: 1600 - left - right,
    height: 840 - top - bottom,
  };
}

[
  { name: "the classic theme", view: {} },
  { name: "a theme that holds the camera wide", view: { zoomMax: 1 } },
  { name: "a theme that limits the push to 1.3", view: { zoomMax: 1.3 } },
  {
    name: "a theme that also lowers the diagram",
    view: { zoomMax: 1, graphicTop: 312 },
  },
].forEach(({ name, view }) => {
  test(`the morph never cuts a line of the native query under ${name}`, () => {
    const patch = makeDiagramViewPatch(view);
    [0, 0.05, 0.2, 0.5, 0.9, 1].forEach((progress) => {
      const port = _getMorphPort({ patch, progress });
      Object.entries(NATIVE_QUERY_LINES).forEach(([line, inner]) => {
        assert.ok(
          _isInside({ inner, outer: port }),
          `${line} at ${progress}: ${JSON.stringify(port)}`,
        );
      });
    });
    const opening = _getMorphPort({ patch });
    assert.equal(
      _isOverlapping({
        first: opening,
        second: NATIVE_REGIONS["Edit query"],
      }),
      false,
      JSON.stringify(opening),
    );
  });
});

test("the morph opens over the excerpt lines the native query repeats", () => {
  const opening = _getMorphPort({ patch: {} });
  const { comment, dataset, filter } = EXCERPT_LINES;
  [dataset, filter].forEach((inner) => {
    assert.ok(_isInside({ inner, outer: opening }), JSON.stringify(opening));
  });
  assert.equal(_isOverlapping({ first: opening, second: comment }), false);
});
