/** When the cards, their traits and their supports turn up, and where. */
import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import {
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  draw,
  getHeight,
  getNames,
  getOpacity,
  getSweep,
  getTheme,
  INPUTS,
  readFrame,
  testUnderEveryTheme,
  VISIBLE_OPACITY,
} from "./foundationStage";

const STAGE_BOX = { left: 0, top: 0, right: 960, bottom: 600 };

/** A theme whose lines are so thick that they hide a support's first steps. */
function _hasThickLines(themeName: string): boolean {
  const { scale, default: line } = getTheme(themeName).semantic.stroke;
  return scale * line > 4;
}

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
      if (!_hasThickLines(themeName)) {
        assert.ok(heights[0] >= 4, `${name}: ${heights[0]} at f87`);
        assert.ok(getOpacity(reads[0].supports[side]) >= VISIBLE_OPACITY);
      }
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

testUnderEveryTheme(
  "cards are up from f12 and clear of the base",
  (themeName) => {
    getNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      const before = readFrame({ frame: 11, input, themeName });
      assert.deepEqual(before.ink, [], `${name}: ink at f11`);
      const [firstCard] = readFrame({ frame: 12, input, themeName }).cards;
      assert.ok(getOpacity(firstCard) >= VISIBLE_OPACITY, `${name} f12`);
      const settled = readFrame({ frame: 44, input, themeName }).cards;
      getSweep({ name, from: 44, to: 84 }).forEach((frame) => {
        const { cards, slab, ink } = readFrame({ frame, input, themeName });
        assert.deepEqual(cards, settled, `${name} f${frame}: a card moves`);
        const above = getUnion(cards.flat())!;
        const base = getUnion(slab);
        assert.ok(!base || !isOverlapping(above, base), `${name} f${frame}`);
        assert.ok(isInside(getUnion(ink)!, STAGE_BOX), `${name} f${frame}`);
      });
    });
  },
);

testUnderEveryTheme(
  "traits that are switched off are gone by f44",
  (themeName) => {
    (["changed", "join without traits"] as const).forEach((name) => {
      const input = INPUTS[name];
      const traits = input.approaches.map(prop("distinction"));
      const getTraits = (frame: number): string[] => {
        return readFrame({ frame, input, themeName })
          .texts.map(prop("label"))
          .filter((label) => {
            return traits.includes(label);
          });
      };
      assert.deepEqual(getTraits(30), traits, `${name} f30`);
      [44, 45, 60, 96, 104, 150].forEach((frame) => {
        assert.deepEqual(getTraits(frame), [], `${name} f${frame}`);
        // They stay in the drawing, so the same words fit at every frame.
        const markup = draw({ frame, input, themeName });
        traits.forEach((trait) => {
          assert.ok(markup.includes(`aria-label="${trait}"`));
        });
      });
    });
  },
);

testUnderEveryTheme("the picture holds from f104 on", (themeName) => {
  getNames(themeName).forEach((name) => {
    const input = INPUTS[name];
    const settled = draw({ frame: 104, input, themeName });
    [105, 120.5, 150, 165, 179].forEach((frame) => {
      assert.equal(draw({ frame, input, themeName }), settled, name);
    });
  });
});
