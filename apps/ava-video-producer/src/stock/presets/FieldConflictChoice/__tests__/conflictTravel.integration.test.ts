/** Every chosen card of a rail goes straight to the left place. */
import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getChosenSides,
  MOTION_THEMES,
  readPlaces,
  type InputName,
} from "./conflictStage";

const RAILS: readonly InputName[] = [
  "right winners on a rail",
  "losers hidden on a rail",
];

test("Classic slides row r from f63 + 4r and lands it on f91 + 4r", () => {
  RAILS.forEach((name) => {
    getChosenSides(name).forEach((side, row) => {
      const read = (frame: number) => {
        return readPlaces({ name, frame }).find((card) => {
          return card.row === row && card.source === side;
        })!.x;
      };
      const start = side === 0 ? 44 : 500;
      assert.equal(read(63 + 4 * row), start, `${name} row ${row}`);
      assert.equal(read(91 + 4 * row), 44, `${name} row ${row}`);
      if (side === 1) {
        assert.ok(read(64 + 4 * row) < 500, `${name} row ${row}`);
        assert.ok(read(90 + 4 * row) > 44, `${name} row ${row}`);
      }
    });
  });
});

MOTION_THEMES.forEach((themeName) => {
  test(`cards go straight to their places under ${themeName}`, () => {
    RAILS.forEach((name) => {
      const sides = getChosenSides(name);
      const read = (frame: number) => {
        return readPlaces({ name, frame, themeName });
      };
      getQuarterFrames({ from: 56, to: 114 }).reduce((last, frame) => {
        const cards = read(frame);
        cards.forEach(({ row, source, x }) => {
          const earlier = last.find((card) => {
            return card.row === row && card.source === source;
          })!;
          const way = source === sides[row] ? -1 : 1;
          const place = `${name} f${frame}: row ${row}`;
          assert.ok((x - earlier.x) * way >= -1e-9, `${place} turns back`);
          assert.ok(x >= 44 && x <= 500, `${place} goes too far`);
        });
        return cards;
      }, read(56));
      const chosen = read(114).filter(({ row, source }) => {
        return source === sides[row];
      });
      assert.equal(chosen.length, sides.length);
      chosen.forEach(({ x }) => {
        assert.equal(x, 44);
      });
    });
  });
});
