/** When the supports grow, from where, and what they hold up. */
import assert from "node:assert/strict";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getHeight,
  getNames,
  getOpacity,
  getSweep,
  INPUTS,
  readFrame,
  testUnderEveryTheme,
  VISIBLE_OPACITY,
} from "./foundationStage";

testUnderEveryTheme("supports only grow out of the base", (themeName) => {
  getNames(themeName).forEach((name) => {
    const input = INPUTS[name];
    const before = readFrame({ frame: 86, input, themeName });
    assert.deepEqual(before.supports, [[], []], `${name}: at f86`);
    const reads = getSweep({ name, from: 87, to: 104 }).map((frame) => {
      return { frame, ...readFrame({ frame, input, themeName }) };
    });
    [0, 1].forEach((side) => {
      const heights = reads.map(({ frame, supports }) => {
        const box = getUnion(supports[side]);
        assert.ok(box, `${name} f${frame}: no support`);
        assert.ok(Math.abs(box.bottom - 390) <= 1, `${name} f${frame}: afloat`);
        return getHeight(box);
      });
      heights.slice(1).forEach((height, index) => {
        assert.ok(height >= heights[index] - 1e-6, `${name}: shrinks`);
      });
      const isHalfway = (height: number): boolean => {
        return height > 15 && height < 45;
      };
      assert.ok(heights.some(isHalfway), `${name}: jumps to its full length`);
      assert.ok(Math.abs(heights[heights.length - 1] - 60) <= 1);
      assert.ok(heights[0] >= 4, `${name}: ${heights[0]} at f87`);
      assert.ok(getOpacity(reads[0].supports[side]) >= VISIBLE_OPACITY);
    });
  });
});

testUnderEveryTheme(
  "each support holds its own card up at f104",
  (themeName) => {
    getNames(themeName).forEach((name) => {
      const { cards, supports } = readFrame({
        frame: 104,
        input: INPUTS[name],
        themeName,
      });
      const places = supports.map((support, side) => {
        const box = getUnion(support)!;
        // The card's border, without its fill, has the support's color.
        const border = getUnion(
          cards[side].filter(({ color }) => {
            return color === support[0].color;
          }),
        );
        assert.ok(border, `${name}: not its card's color`);
        assert.ok(Math.abs(box.top - 330) <= 1, `${name}: short of its card`);
        assert.ok(border.bottom >= box.top - 1, `${name}: a gap at its card`);
        assert.ok(border.left < box.left && box.right < border.right);
        return box.left;
      });
      assert.ok(places[1] - places[0] > 100, `${name}: on one place`);
    });
  },
);
