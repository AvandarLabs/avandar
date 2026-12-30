/** When the cards and their traits turn up, and where. */
import assert from "node:assert/strict";
import { prop } from "@avandar/utils";
import {
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  draw,
  getNames,
  getOpacity,
  getSweep,
  INPUTS,
  readFrame,
  testUnderEveryTheme,
  VISIBLE_OPACITY,
} from "./foundationStage";

const STAGE_BOX = { left: 0, top: 0, right: 960, bottom: 600 };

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
