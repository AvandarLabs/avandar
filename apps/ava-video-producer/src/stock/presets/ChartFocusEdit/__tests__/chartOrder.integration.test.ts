/** The order of the steps, under every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getBarOpacities,
  getHeadingOpacity,
  getPointerOpacity,
} from "./chartOpacities";
import {
  draw,
  getFrames,
  getMotion,
  INPUTS,
  readFrame,
  themeNames,
} from "./chartStage";
import type { Input } from "../ChartFocusEdit.schema";

const { after: AFTER } = INPUTS.default.headings;

/** The frame the names and numbers have landed on, and the next cue. */
function _getLanding(themeName: string): { landed: number; cue: number } {
  const input = INPUTS.default;
  const settled = readFrame({ frame: 150, input, themeName }).numbers;
  const isLanded = (frame: number): boolean => {
    return readFrame({ frame, input, themeName }).numbers.every(
      ({ left }, row) => {
        return Math.abs(left - settled[row].left) < 1e-6;
      },
    );
  };
  const frames = getFrames({ from: 45, to: 140, step: 0.25 });
  const landed = frames.find(isLanded)!;
  const cue = frames.find((frame) => {
    return draw({ frame, input, themeName }).includes(AFTER);
  })!;
  return { landed, cue };
}

themeNames.forEach((themeName) => {
  test(`the last of five rows is there by f36 under ${themeName}`, () => {
    const markup = draw({ frame: 36, input: INPUTS["long-rows"], themeName });
    const opacities = [
      ...markup.matchAll(/data-chart-row="[^"]*" opacity="([^"]*)"/g),
    ].map(([, opacity]) => {
      return Number(opacity);
    });
    assert.deepEqual(opacities, [1, 1, 1, 1, 1]);
  });
});

themeNames.forEach((themeName) => {
  test(`the next step waits for the landing under ${themeName}`, () => {
    const { landed, cue } = _getLanding(themeName);
    assert.ok(cue > landed, `Landed at ${landed}, next step at ${cue}`);
    assert.ok(cue - landed <= 2, `Landed at ${landed}, next step at ${cue}`);
    const first = readFrame({ frame: cue, input: INPUTS.default, themeName });
    assert.ok(getPointerOpacity(first) > 0.1, "The pointer is not painted");
    assert.ok(getHeadingOpacity({ drawn: first, heading: AFTER }) > 0.1);
    const held = readFrame({
      frame: cue - 0.25,
      input: INPUTS.default,
      themeName,
    });
    assert.deepEqual(getBarOpacities(held), [1, 1, 1]);
  });

  test(`everything rests 12 frames before the loop fade under ${themeName}`, () => {
    const fade = 180 - Math.max(30, getMotion(themeName).loopFade.graphic);
    (["default", "changed", "direct"] as const).forEach((inputName) => {
      const input: Input = INPUTS[inputName];
      const settled = draw({ frame: fade - 12, input, themeName });
      assert.doesNotMatch(settled, /NaN|Infinity/);
      [fade - 8.25, fade, 179].forEach((frame) => {
        assert.equal(draw({ frame, input, themeName }), settled, inputName);
      });
    });
  });

  test(`no step runs back under ${themeName}`, () => {
    const frames = getFrames({ from: 0, to: 140, step: 0.5 }).map((frame) => {
      const drawn = readFrame({ frame, input: INPUTS.default, themeName });
      assert.doesNotMatch(drawn.markup, /NaN|Infinity/, `f${frame}`);
      return {
        frame,
        soft: getBarOpacities(drawn)[0],
        pointer: getPointerOpacity(drawn),
      };
    });
    frames.slice(1).forEach(({ frame, soft, pointer }, index) => {
      assert.ok(soft <= frames[index].soft + 1e-9, `f${frame}: bar`);
      assert.ok(pointer >= frames[index].pointer - 1e-9, `f${frame}: pointer`);
      assert.ok(soft >= 0.35 - 1e-9 && soft <= 1, `f${frame}: ${soft}`);
    });
  });
});
