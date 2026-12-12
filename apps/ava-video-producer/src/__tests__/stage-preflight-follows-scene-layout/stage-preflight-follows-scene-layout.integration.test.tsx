/*
 * The stage text fit report and the stage scenes share one layout. For each
 * fit in `AGREEMENT_ROWS`, the report accepts what the scene draws and names
 * the field of what the scene cannot draw. A race counter no size fits is
 * refused and drawn at its smallest size, and a scene constant moves both
 * verdicts.
 */
import "../../../scripts/yaml/registerYaml";
import "../../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import {
  AGREEMENT_ROWS,
  COUNTER_FIELD,
  makePairShot,
  makeWindowShot,
} from "./stage-preflight-follows-scene-layout.fixtures";
import type { Shot, Storyboard } from "../../storyboard/schema/schema";
import type { ThemeSourceOptions } from "../themedStageTestHelpers";

// Loaded after the hooks register, so scenes get the test Remotion.
const { ShotView } = await import("../../storyboard/StoryFilm/ShotView");
const { getStoryboardTextFitReport } =
  await import("../../showcase/textFit/getStoryboardTextFitReport");
const { makeMixedStoryboardPlan } =
  await import("../../showcase/textFit/__tests__/filmTextFit.fixtures");
const {
  getCounterFontSizeFromMarkup,
  makeStageThemeSnapshot,
  makeStageThemeSource,
  makeThemeFromSource,
  renderThemedElement,
} = await import("../themedStageTestHelpers");
const { SCENE_TITLE_FIT, SceneHeaderLayout } =
  await import("../../scenes/SceneShell/SceneHeader/SceneHeaderLayout");
const { HEADLINE_BOX } =
  await import("../../scenes/TiltedWindowScene/windowTilt");
const { RACE_COUNTER_FIT, TiltedWindowLayout } =
  await import("../../scenes/TiltedWindowScene/TiltedWindowLayout");

type ShotCheck = { shot: Shot; theme: ThemeSourceOptions };

type TestOverride<Target extends object, Key extends keyof Target> = {
  context: TestContext;
  target: Target;
  key: Key;
  value: Target[Key];
};

/** Every fixture's timing holds this frame, so each scene draws its text. */
const FRAME = 30;

/** What a scene throws when its text cannot be drawn. */
const CANNOT_DRAW = /cannot (?:fit|wrap|be measured)/;

function _makePlanWithShot(shot: Shot): Storyboard {
  return {
    ...makeMixedStoryboardPlan(),
    id: `stage-preflight-${shot.scene}`,
    captions: false,
    narration: [],
    shots: [shot],
  };
}

function _getReportFields({ shot, theme }: Readonly<ShotCheck>): string[] {
  const report = getStoryboardTextFitReport({
    plan: _makePlanWithShot(shot),
    theme: makeStageThemeSnapshot(theme),
  });
  return report.issues.map(prop("field"));
}

function _renderShot({ shot, theme }: Readonly<ShotCheck>): string {
  const plan = _makePlanWithShot(shot);
  Object.assign(globalThis, { __testFrame: FRAME });
  // Captions are off, so the report checks the scene at the plan's height.
  return renderThemedElement({
    source: makeStageThemeSource(theme),
    children: createElement(ShotView, {
      shot,
      frame: FRAME,
      width: plan.width,
      height: plan.height,
    }),
  });
}

function _getRenderError(check: Readonly<ShotCheck>): string | undefined {
  try {
    _renderShot(check);
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/** Long enough to shrink below the heading's size, short enough for 32 px. */
const SHRINKING_TITLE =
  "Quarterly revenue by region, product line, sales channel and customer segment";

const INTER_THEME: ThemeSourceOptions = { fontId: "inter" };

function _overrideForTest<Target extends object, Key extends keyof Target>({
  context,
  target,
  key,
  value,
}: Readonly<TestOverride<Target, Key>>): void {
  const original = target[key];
  target[key] = value;
  context.after(() => {
    target[key] = original;
  });
}

AGREEMENT_ROWS.forEach((row) => {
  test(`a fitting ${row.fit} passes the report and draws`, () => {
    const check = { shot: row.fitting, theme: row.theme };
    assert.equal(_getReportFields(check).includes(row.field), false);
    assert.equal(_getRenderError(check), undefined);
  });
  test(`a failing ${row.fit} is refused at ${row.field} and does not draw`, () => {
    const check = { shot: row.failing, theme: row.theme };
    assert.equal(_getReportFields(check).includes(row.field), true);
    assert.match(_getRenderError(check) ?? "", CANNOT_DRAW);
  });
});

test("raising the scene title minimum above a heading's fitted size makes the report and the scene refuse it", (context) => {
  const shot: Shot = {
    id: "shot-1",
    scene: "typography",
    durationInFrames: 90,
    transitionInFrames: 0,
    props: { title: SHRINKING_TITLE, lines: ["Hello world"] },
  };
  const check = { shot, theme: INTER_THEME };
  const { text } = makeThemeFromSource(
    makeStageThemeSource(INTER_THEME),
  ).semantic;
  const fitted = SceneHeaderLayout.fitTitle({
    title: SHRINKING_TITLE,
    width: 1600,
    text,
  });
  assert.ok(
    fitted.fontSize < text.stage.sceneHeading.fontSize,
    "the title must shrink to fit, so the new minimum stays at or below the requested size",
  );
  assert.equal(_getReportFields(check).includes("shots.0.props.title"), false);
  assert.equal(_getRenderError(check), undefined);
  _overrideForTest({
    context,
    target: SCENE_TITLE_FIT,
    key: "minFontSize",
    value: fitted.fontSize + 1,
  });
  assert.equal(_getReportFields(check).includes("shots.0.props.title"), true);
  assert.match(_getRenderError(check) ?? "", CANNOT_DRAW);
});

test("narrowing HEADLINE_BOX makes the report and the scene refuse a headline both accepted", (context) => {
  const check = { shot: makeWindowShot("Ship faster"), theme: INTER_THEME };
  const field = "shots.0.props.headlines.0.lines";
  assert.equal(_getReportFields(check).includes(field), false);
  assert.equal(_getRenderError(check), undefined);
  _overrideForTest({
    context,
    target: HEADLINE_BOX,
    key: "width",
    value: 0.02,
  });
  assert.equal(_getReportFields(check).includes(field), true);
  assert.match(_getRenderError(check) ?? "", CANNOT_DRAW);
});

/** Every plan `_makePlanWithShot` builds is 1000 px tall with captions off. */
const SCENE_HEIGHT = 1000;

function _getLeftCounterFontSize(
  check: Readonly<ShotCheck & { counterText: string }>,
): number | undefined {
  return getCounterFontSizeFromMarkup({
    markup: _renderShot(check),
    counterText: check.counterText,
  });
}

function _getSmallestCounterSize(): number {
  const targetSize = SCENE_HEIGHT * RACE_COUNTER_FIT.heightFraction;
  return Math.max(
    RACE_COUNTER_FIT.minFontSize,
    Math.floor(targetSize * RACE_COUNTER_FIT.minSizeFraction),
  );
}

test("a fitting race counter passes the report and draws above its smallest size", () => {
  const check = { shot: makePairShot({ to: 10 }), theme: INTER_THEME };
  assert.equal(_getReportFields(check).includes(COUNTER_FIELD), false);
  const fontSize = _getLeftCounterFontSize({ ...check, counterText: "10.0" });
  assert.ok(
    fontSize !== undefined && fontSize > _getSmallestCounterSize(),
    "the fitting counter must be drawn above its smallest size",
  );
});

test("a race counter no size fits is refused at its field and drawn at its smallest size", () => {
  const check = {
    shot: makePairShot({ to: 1e20, precision: 3 }),
    theme: INTER_THEME,
  };
  assert.equal(_getReportFields(check).includes(COUNTER_FIELD), true);
  assert.equal(
    _getLeftCounterFontSize({
      ...check,
      counterText: "100,000,000,000,000,000,000.000",
    }),
    _getSmallestCounterSize(),
  );
});

test("raising the race counter minimum above a counter's fitted size makes the report refuse it and the scene draw it at that minimum", (context) => {
  const counter = { from: 0, to: 1234567890, precision: 1 };
  const check = { shot: makePairShot(counter), theme: INTER_THEME };
  const { text } = makeThemeFromSource(
    makeStageThemeSource(INTER_THEME),
  ).semantic;
  const sizing = TiltedWindowLayout.fitCounter({
    counter,
    side: 0,
    width: 1600,
    height: SCENE_HEIGHT,
    text,
  });
  assert.ok(
    sizing.fits &&
      sizing.fontSize < SCENE_HEIGHT * RACE_COUNTER_FIT.heightFraction,
    "the counter must shrink to fit, so the new minimum stays below its target",
  );
  assert.equal(_getReportFields(check).includes(COUNTER_FIELD), false);
  const raisedMinimum = sizing.fontSize + 1;
  _overrideForTest({
    context,
    target: RACE_COUNTER_FIT,
    key: "minFontSize",
    value: raisedMinimum,
  });
  assert.equal(_getReportFields(check).includes(COUNTER_FIELD), true);
  assert.equal(
    _getLeftCounterFontSize({ ...check, counterText: "1,234,567,890.0" }),
    raisedMinimum,
  );
});
