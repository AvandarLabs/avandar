/** No theme can commit the cache early, late or in pieces. */
import assert from "node:assert/strict";
import test from "node:test";
import { getCacheSceneFromFrame } from "../getCacheSceneFromFrame";
import {
  getCacheScheduleFromMotion,
  type CacheSchedule,
} from "../getCacheScheduleFromMotion";
import {
  drawCache,
  getCacheFrameFromMarkup,
  getMissingIdsFromInput,
  getMotionFromThemeName,
  getPortsFromMarkup,
  getQuarterFrames,
  INPUTS,
  THEME_SOURCES,
} from "./cacheStage";

const THEME_NAMES = Object.keys(THEME_SOURCES);
/** Reading time the finished picture keeps before the loop fade. */
const HOLD = 12;
/** The stock frame at which the films that nest this preset hold it. */
const NESTED_REST = 150;

function _getSchedule(themeName: string): CacheSchedule {
  return getCacheScheduleFromMotion(getMotionFromThemeName(themeName));
}

test("the steps keep their cues under classic", () => {
  assert.deepEqual(_getSchedule("classic"), {
    request: { from: 29, to: 41 },
    coveredAt: 42,
    missing: { from: 61, to: 79 },
    growth: { from: 97, to: 128 },
    commitAt: 129,
    settle: { from: 129, to: 146 },
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`every step waits for the last and the end holds under ${themeName}`, () => {
    const schedule = _getSchedule(themeName);
    const { request, coveredAt, missing, growth, commitAt, settle } = schedule;
    const cues = [
      request.from,
      request.to,
      coveredAt,
      missing.from,
      missing.to,
      growth.from,
      growth.to,
      commitAt,
      settle.to,
    ];
    cues.forEach((cue, index) => {
      assert.ok(index === 0 || cue >= cues[index - 1], cues.join(" "));
    });
    const loopFade = 180 - getMotionFromThemeName(themeName).loopFade.graphic;
    assert.ok(settle.to + HOLD <= loopFade, `${settle.to} of ${loopFade}`);
    assert.ok(settle.to <= NESTED_REST);
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`routes and growth only advance, and end before the commit, under ${themeName}`, () => {
    const motion = getMotionFromThemeName(themeName);
    const { missing, commitAt } = _getSchedule(themeName);
    const input = INPUTS["two-new"];
    const frames = getQuarterFrames({ from: 0, to: 180 });
    const scenes = frames.map((frame) => {
      return getCacheSceneFromFrame({ frame, input, motion });
    });
    scenes.forEach((scene, index) => {
      const label = `f${frames[index]}`;
      const last = scenes[index - 1] ?? scene;
      assert.ok(scene.width >= last.width && scene.width <= 672, label);
      assert.ok(
        (scene.missingProgress ?? 1) >= (last.missingProgress ?? 0),
        label,
      );
      assert.ok(!scene.isMissingShown || scene.missingProgress === 1, label);
      assert.ok(!scene.isCommitted || scene.width === 672, label);
      assert.ok(scene.width === 336 || frames[index] > missing.to, label);
      assert.equal(scene.isCommitted, frames[index] >= commitAt, label);
      assert.equal(scene.held.length, scene.isCommitted ? 4 : 2, label);
    });
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`a route arrives on its last frame, with its port and its slots, under ${themeName}`, () => {
    const motion = getMotionFromThemeName(themeName);
    const { request, missing } = _getSchedule(themeName);
    const input = INPUTS["two-new"];
    const getScene = (frame: number) => {
      return getCacheSceneFromFrame({ frame, input, motion });
    };
    const frames = getQuarterFrames({ from: 29, to: 97 });
    frames.forEach((frame) => {
      const { requestProgress = 0, missingProgress = 0 } = getScene(frame);
      const label = `f${frame}: ${requestProgress} ${missingProgress}`;
      assert.ok(requestProgress < 1 || frame >= request.to, label);
      assert.equal(missingProgress === 1, frame >= missing.to, label);
      assert.equal(getScene(frame).isMissingShown, missingProgress === 1);
    });
    assert.equal(getScene(request.to).requestProgress, 1);
    const isWild = /rough|wildest/.test(themeName);
    [missing.to - 0.25, missing.to].forEach((frame) => {
      const markup = drawCache({ frame, input, themeName });
      const { pending } = getCacheFrameFromMarkup(markup);
      const numArrived = frame === missing.to ? 2 : 0;
      assert.equal(pending.length, numArrived, `f${frame}`);
      if (!isWild) {
        assert.equal(getPortsFromMarkup(markup).length, numArrived);
      }
    });
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`the commit is whole and then stays still under ${themeName}`, () => {
    const { commitAt, settle } = _getSchedule(themeName);
    const input = INPUTS.default;
    const draw = (frame: number): string => {
      return drawCache({ frame, input, themeName });
    };
    const before = draw(commitAt - 0.01);
    const after = draw(commitAt);
    const missingIds = getMissingIdsFromInput(input);
    missingIds.forEach((id) => {
      assert.ok(before.includes(`data-missing-column="${id}"`));
      assert.ok(!before.includes(`data-cache-column="${id}"`));
      assert.ok(!after.includes(`data-missing-column="${id}"`));
      assert.ok(after.includes(`data-cache-column="${id}"`));
    });
    assert.equal(before.match(/data-covered-request=/g)?.length, 1);
    assert.equal(after.match(/data-covered-request=/g)?.length, 2);
    const last =
      180 - getMotionFromThemeName(themeName).loopFade.graphic - 0.25;
    const settled = draw(settle.to);
    [settle.to + 0.25, settle.to + 5, last].forEach((frame) => {
      assert.equal(draw(frame), settled, `f${frame}`);
    });
  });
});

test("a film that rests at stock f150 rests on the finished picture", () => {
  ["classic", "slow-tempo", "slowest-everything"].forEach((themeName) => {
    const at = (frame: number): string => {
      return drawCache({ frame, input: INPUTS.nested, themeName });
    };
    assert.equal(at(NESTED_REST), at(NESTED_REST + 1), themeName);
    const { columnIds, pending } = getCacheFrameFromMarkup(at(NESTED_REST));
    assert.deepEqual(columnIds, ["key", "name", "value"]);
    assert.deepEqual(pending, []);
  });
});
