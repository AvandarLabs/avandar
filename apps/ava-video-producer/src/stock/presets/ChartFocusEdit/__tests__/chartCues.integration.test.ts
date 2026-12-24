/** When each step of the chart starts and ends. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  getBarOpacities,
  getHeadingOpacity,
  getPointerOpacity,
} from "./chartOpacities";
import { draw, getFrames, INPUTS, readFrame } from "./chartStage";
import type { Input } from "../ChartFocusEdit.schema";

const { before: BEFORE, after: AFTER } = INPUTS.default.headings;

test("every row of the chart is complete on its cue", () => {
  const input = INPUTS["long-rows"];
  const readOpacities = (frame: number): number[] => {
    const { names, numbers, bars } = readFrame({ frame, input });
    assert.equal(bars.size, names.length, `f${frame}`);
    return [...names, ...numbers].map(({ text }) => {
      return text.lines[0].opacity;
    });
  };
  const complete = Array.from({ length: 10 }, () => {
    return 1;
  });
  getFrames({ from: 12, to: 46 }).forEach((frame) => {
    assert.deepEqual(readOpacities(frame), complete, `f${frame}`);
  });
  assert.deepEqual(readOpacities(11.75), []);
  const settled = draw({ frame: 45, input });
  assert.equal(draw({ frame: 12, input }), settled);
});

test("names and numbers leave at f46 and land at f72", () => {
  const places = [45, 45.75, 46, 71, 72, 150].map((frame) => {
    const { names, numbers } = readFrame({ frame, input: INPUTS.default });
    return [names[1].left, numbers[1].left];
  });
  const [rest, last, left, arriving, landed, hold] = places;
  assert.deepEqual(last, rest);
  assert.ok(left[0] > rest[0] && left[1] < rest[1]);
  assert.ok(arriving[0] < landed[0] && arriving[1] > landed[1]);
  assert.deepEqual(landed, hold);
});

(["both", "focus"] as const).forEach((treatment) => {
  test(`the other bars soften and the pointer shows from f73 in ${treatment}`, () => {
    const input: Input = { ...INPUTS.default, treatment };
    const read = (frame: number) => {
      return readFrame({ frame, input });
    };
    getFrames({ from: 40, to: 72.75, step: 0.25 }).forEach((frame) => {
      const drawn = read(frame);
      assert.deepEqual(getBarOpacities(drawn), [1, 1, 1], `f${frame}`);
      assert.doesNotMatch(drawn.markup, /data-context/, `f${frame}`);
    });
    assert.equal(getPointerOpacity(read(73)), 1);
    const [paper, ink, labels] = getBarOpacities(read(74));
    assert.ok(paper < 1 && labels < 1);
    assert.equal(ink, 1);
    assert.ok(getBarOpacities(read(105))[0] > getBarOpacities(read(106))[0]);
    assert.deepEqual(getBarOpacities(read(106)), [0.35, 1, 0.35]);
    assert.equal(getPointerOpacity(read(106)), 1);
  });
});

test("direct labels alone select nothing, even when a focus is named", () => {
  const input: Input = { ...INPUTS.direct, focusId: "ink" };
  [73, 106, 150].forEach((frame) => {
    const drawn = readFrame({ frame, input });
    assert.deepEqual(getBarOpacities(drawn), [1, 1, 1]);
    assert.doesNotMatch(drawn.markup, /data-context/);
  });
});

(["direct-labels", "focus", "both"] as const).forEach((treatment) => {
  test(`one heading at a time stands in the slot in ${treatment}`, () => {
    const input: Input = { ...INPUTS.default, treatment };
    getFrames({ from: 0, to: 179, step: 0.25 }).forEach((frame) => {
      const drawn = readFrame({ frame, input });
      const [before, after] = [BEFORE, AFTER].map((heading) => {
        return getHeadingOpacity({ drawn, heading });
      });
      if (frame < 73) {
        assert.deepEqual([before, after], [1, 0], `f${frame}`);
      } else {
        assert.deepEqual([before, after], [0, 1], `f${frame}`);
      }
    });
  });
});
