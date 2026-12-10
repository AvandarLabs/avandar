/*
 * The stage text fit report and the stage scenes share one layout. For every
 * shared fit, the report accepts what the scene draws and names the field of
 * what the scene cannot draw, and a scene constant moves both verdicts.
 */
import "../../scripts/yaml/registerYaml";
import "../../tests/helpers/registerRemotionTestHooks";
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { createElement } from "react";
import { AGREEMENT_ROWS } from "./stage-preflight-follows-scene-layout.fixtures";
import type { ThemeSourceOptions } from "../scenes/layout/__tests__/themedStageTestHelpers";
import type { Storyboard } from "../storyboard/schema/schema";

// Loaded after the hooks register, so scenes get the test Remotion.
const { ShotView } = await import("../storyboard/StoryFilm/ShotView");
const { getStoryboardTextFitReport } =
  await import("../showcase/textFit/getStoryboardTextFitReport");
const { makeMixedStoryboardPlan } =
  await import("../showcase/textFit/__tests__/filmTextFit.fixtures");
const { makeStageThemeSnapshot, makeStageThemeSource, renderThemedElement } =
  await import("../scenes/layout/__tests__/themedStageTestHelpers");

type Shot = Storyboard["shots"][number];

type ShotCheck = Readonly<{ shot: Shot; theme: ThemeSourceOptions }>;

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

function _getReportFields({ shot, theme }: ShotCheck): string[] {
  const report = getStoryboardTextFitReport({
    plan: _makePlanWithShot(shot),
    theme: makeStageThemeSnapshot(theme),
  });
  return report.issues.map(prop("field"));
}

function _renderShot({ shot, theme }: ShotCheck): string {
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

function _getRenderError(check: ShotCheck): string | undefined {
  try {
    _renderShot(check);
    return undefined;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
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
