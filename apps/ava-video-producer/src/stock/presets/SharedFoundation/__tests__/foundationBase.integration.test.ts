/** When the base closes or comes up, and when it is named. */
import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import {
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getGap,
  getNames,
  getOpacity,
  getSweep,
  getTheme,
  INPUTS,
  isHandDrawn,
  readFrame,
  testUnderEveryTheme,
  VISIBLE_OPACITY,
} from "./foundationStage";

const STAGE_BOX = { left: 0, top: 0, right: 960, bottom: 600 };
const JOINING = ["default", "join without a connector"] as const;
/** Words under this line belong to the base, not to a card. */
const BASE_TOP = 390;

testUnderEveryTheme(
  "the base names nothing before it is whole",
  (themeName) => {
    getNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      const words = [input.foundationLabel, input.sharedPrinciple];
      [45, 48, 49, 60, 72, 82.75, 83].forEach((frame) => {
        const { texts } = readFrame({ frame, input, themeName });
        const early = texts.filter(({ label, top }) => {
          return words.includes(label) && top > BASE_TOP;
        });
        assert.deepEqual(early, [], `${name} f${frame}`);
      });
      [84, 104, 150].forEach((frame) => {
        const { markup, texts } = readFrame({ frame, input, themeName });
        words.forEach((word) => {
          const painted = texts.filter(({ label, top }) => {
            return label === word && top > BASE_TOP;
          });
          assert.equal(painted.length, 1, `${name} f${frame}: ${word}`);
        });
        // Nothing cuts the words on their way in.
        assert.doesNotMatch(
          markup,
          /clip-path="[^"]*"[^>]*>(?:(?!<\/g>).)*data-shared-principle/,
        );
      });
    });
  },
);

testUnderEveryTheme(
  "two bordered halves close their gap evenly by f83",
  (themeName) => {
    JOINING.forEach((name) => {
      const input = INPUTS[name];
      assert.deepEqual(readFrame({ frame: 44, input, themeName }).slab, []);
      const first = readFrame({ frame: 45, input, themeName });
      ["left", "right"].forEach((side) => {
        const fill = first.slab.filter(({ data }) => {
          return `data-foundation-${side}` in data;
        });
        const border = first.slab.filter(({ data }) => {
          return data["data-foundation-border"] === side;
        });
        assert.ok(getOpacity(fill) >= VISIBLE_OPACITY, `${side} at f45`);
        // Four closed edges at the least, more when they are drawn by hand.
        assert.ok(border.length >= 4, `${side} has no border of its own`);
      });
      const gaps = getSweep({ name, from: 45, to: 83 }).map((frame) => {
        return { frame, ...getGap(readFrame({ frame, input, themeName })) };
      });
      gaps.forEach(({ frame, left, right }, index) => {
        const place = `${name} f${frame}: ${left} and ${right}`;
        // A hand-drawn edge may stray 1.5 units from its place on each side.
        const slack = isHandDrawn(themeName) ? 3 : 1e-6;
        assert.ok(Math.abs(left - right) <= slack, place);
        if (index > 0) {
          assert.ok(left <= gaps[index - 1].left + 1e-6, place);
          assert.ok(right <= gaps[index - 1].right + 1e-6, place);
        }
      });
      assert.ok(gaps[0].left > 20, `${name}: no gap to close`);
      // Whole frames, on which a hand-drawn edge strays the same way.
      const steps = gaps.filter(({ frame }) => {
        return name === "default" && Number.isInteger(frame);
      });
      steps.slice(1).forEach(({ frame, left, right }, index) => {
        const before = steps[index];
        const closed = before.left + before.right - left - right;
        // The last one too, so the gap is still open on the frame before.
        assert.ok(closed >= 1, `${name} f${frame}: ${closed} in a frame`);
      });
      if (name === "default" && !isHandDrawn(themeName)) {
        assert.ok(gaps[0].left < 49.5, `still at f45: ${gaps[0].left}`);
      }
      const settled = gaps[gaps.length - 1];
      assert.ok(Math.abs(settled.left) < 1e-6, `${name}: gap at f83`);
      assert.ok(Math.abs(settled.right) < 1e-6, `${name}: gap at f83`);
    });
  },
);

testUnderEveryTheme("one lower edge and no seam from f83 on", (themeName) => {
  getNames(themeName).forEach((name) => {
    const input = INPUTS[name];
    const getEdges = (frame: number) => {
      return readFrame({ frame, input, themeName }).slab.filter(
        ({ top, left, right, data }) => {
          return (
            "data-foundation-edge" in data &&
            top > 480 &&
            left <= 82 &&
            right >= 878
          );
        },
      );
    };
    assert.equal(getEdges(82.75).length, 0, `${name}: edge before contact`);
    assert.ok(getOpacity(getEdges(83)) > 0.99, `${name}: edge at f83`);
    [83, 84, 104, 150].forEach((frame) => {
      const { elevated } = getTheme(themeName).semantic.color;
      const seams = readFrame({ frame, input, themeName }).slab.filter(
        ({ left, right, top, bottom, color }) => {
          // Upright ink in the middle, other than the pieces' own fill.
          return (
            left > 440 &&
            right < 520 &&
            bottom - top > 100 &&
            color !== elevated
          );
        },
      );
      assert.deepEqual(seams, [], `${name} f${frame}`);
    });
  });
});

testUnderEveryTheme(
  "an uncovered base rises whole from the lower edge",
  (themeName) => {
    const input = INPUTS.changed;
    assert.deepEqual(readFrame({ frame: 44, input, themeName }).slab, []);
    const tops = getQuarterFrames({ from: 45, to: 83 }).map((frame) => {
      const { slab } = readFrame({ frame, input, themeName });
      const fills = slab.filter(({ data, color }) => {
        return (
          "data-continuous-foundation" in data &&
          color === getTheme(themeName).semantic.color.elevated
        );
      });
      assert.equal(fills.length, 1, `f${frame}`);
      const [{ left, right, top, bottom, opacity }] = fills;
      assert.deepEqual([left, right], [80, 880]);
      assert.ok(Math.abs(bottom - top - 160) < 1e-6, `f${frame}: squashed`);
      assert.ok(opacity >= VISIBLE_OPACITY, `f${frame}: ${opacity}`);
      assert.ok(isInside(getUnion(slab)!, STAGE_BOX), `f${frame}: off stage`);
      return top;
    });
    tops.slice(1).forEach((top, index) => {
      assert.ok(top <= tops[index] - 0.01, `stands still at ${top}`);
    });
    assert.ok(tops[0] > 410, `starts at ${tops[0]}`);
    assert.equal(tops[tops.length - 1], 390);
  },
);

testUnderEveryTheme(
  "the base's words stand clear of its lines",
  (themeName) => {
    getNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      const { texts, slab } = readFrame({ frame: 150, input, themeName });
      const { elevated } = getTheme(themeName).semantic.color;
      const lines = slab.filter(({ color }) => {
        return color !== elevated;
      });
      texts
        .filter(({ top }) => {
          return top > BASE_TOP;
        })
        .forEach((text) => {
          lines.forEach((line) => {
            assert.ok(!isOverlapping(text, line), `${name}: ${text.label}`);
          });
        });
    });
  },
);
