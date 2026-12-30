import assert from "node:assert/strict";
import test from "node:test";
import {
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getMarkedBox, getShare } from "./seedReadings";
import { drawSeed, getMoveThemes, MOVE_THEMES, type Shot } from "./seedStage";
import {
  forEachCarry,
  getSeedInputs,
  getWalls,
  LARGEST_THEMES,
} from "./seedWays";

function _getLid(shot: Readonly<Shot>): Box {
  return getMarkedBox({ markup: drawSeed(shot), name: "data-jar-lid" })!;
}

test("a share lies still until it is picked up and stays where it lands", () => {
  forEachCarry({
    themes: MOVE_THEMES,
    check: ({ place, leaves, lands, input, themeName, name }) => {
      const read = (frame: number) => {
        return getShare({
          markup: drawSeed({ frame, input, themeName }),
          place,
        })!;
      };
      const where = `${name} ${themeName} ${place}`;
      const start = read(leaves);
      const end = read(lands);
      assert.ok(start.left < end.left, where);
      assert.ok(read(leaves + 1).top < start.top, `${where} answers the cue`);
      assert.notDeepEqual(read(lands - 0.25), end, `${where} lands on the cue`);
      const path = getQuarterFrames({ from: leaves, to: lands }).map(read);
      path.slice(1).forEach((share, index) => {
        assert.ok(share.left >= path[index].left - 1e-9, `${where} goes back`);
      });
    },
  });
});

test("a share is never moved in leaps and slows down before it lands", () => {
  forEachCarry({
    themes: ["classic", "avandar", "figtree-studio", "inter-studio"],
    check: ({ place, leaves, lands, input, themeName, name }) => {
      const where = `${name} ${themeName} ${place}`;
      const path = Array.from({ length: lands - leaves + 1 }, (_, step) => {
        const markup = drawSeed({ frame: leaves + step, input, themeName });
        return getShare({ markup, place })!;
      });
      const steps = path.slice(1).map((share, index) => {
        return Math.hypot(
          share.left - path[index].left,
          share.top - path[index].top,
        );
      });
      const largest = Math.max(...steps);
      assert.ok(largest <= 60, `${where} ${largest}`);
      const last = steps[steps.length - 1];
      assert.ok(last <= largest / 4, `${where} lands at ${last} a frame`);
    },
  });
});

test("a share clears the jar, its lid and the tray on its whole way", () => {
  forEachCarry({
    themes: [...MOVE_THEMES, ...LARGEST_THEMES],
    check: ({ place, leaves, lands, input, themeName, name }) => {
      getQuarterFrames({ from: leaves, to: lands }).forEach((frame) => {
        const markup = drawSeed({ frame, input, themeName });
        const share = getShare({ markup, place })!;
        getWalls(markup).forEach((wall) => {
          assert.ok(
            !isOverlapping(share, wall),
            `${name} ${themeName} ${place} f${frame}`,
          );
        });
      });
    },
  });
});

test("the hand holds the middle of a share from the pick up to the landing", () => {
  forEachCarry({
    themes: MOVE_THEMES,
    check: ({ place, leaves, lands, input, themeName, name }) => {
      getQuarterFrames({ from: leaves, to: lands }).forEach((frame) => {
        const markup = drawSeed({ frame, input, themeName });
        const share = getShare({ markup, place })!;
        const where = `${name} ${themeName} ${place} f${frame}`;
        const [, x, y] = markup
          .match(/data-seed-hand="[^"]*"><line[^>]* x2="([^"]*)" y2="([^"]*)"/)!
          .map(Number);
        assert.ok(Math.abs(x - (share.left + share.right) / 2) < 1e-9, where);
        assert.ok(Math.abs(y - share.top) < 1e-9, where);
      });
    },
  });
});

test("the lid is off before a loss is taken and back only once it is clear", () => {
  getSeedInputs().forEach(({ name, input }) => {
    if (input.crop.storageLossQuantity === 0) {
      return;
    }
    getMoveThemes({ name, themes: MOVE_THEMES }).forEach((themeName) => {
      const where = `${name} ${themeName}`;
      const closed = _getLid({ frame: 57, input, themeName });
      const open = _getLid({ frame: 74, input, themeName });
      assert.ok(closed.top - open.top > 30, where);
      getQuarterFrames({ from: 74, to: 92 }).forEach((frame) => {
        assert.deepEqual(_getLid({ frame, input, themeName }), open, where);
      });
      assert.deepEqual(_getLid({ frame: 100, input, themeName }), closed);
      getQuarterFrames({ from: 92, to: 100 }).forEach((frame) => {
        const markup = drawSeed({ frame, input, themeName });
        const share = getShare({ markup, place: "lost" })!;
        const { right } = getMarkedBox({ markup, name: "data-seed-jar" })!;
        assert.ok(share.left > right, `${where} f${frame}`);
      });
    });
  });
});

test("the bed is ready before f124 and drawn by the hand that sows", () => {
  getSeedInputs().forEach(({ name, input }) => {
    if (input.crop.sownQuantity === 0) {
      return;
    }
    getMoveThemes({ name, themes: MOVE_THEMES }).forEach((themeName) => {
      const read = (frame: number) => {
        const markup = drawSeed({ frame, input, themeName });
        return getMarkedBox({ markup, name: "data-furrow" });
      };
      const where = `${name} ${themeName}`;
      assert.equal(read(107.75), undefined, where);
      const ready = read(122)!;
      assert.deepEqual(read(150), ready, where);
      const plot = getMarkedBox({
        markup: drawSeed({ frame: 150, input, themeName }),
        name: "data-same-plot",
      })!;
      const share = getShare({
        markup: drawSeed({ frame: 144, input, themeName }),
        place: "sown",
      })!;
      assert.ok(ready.left <= share.left && ready.right >= share.right, where);
      assert.ok(plot.left < share.left && plot.right > share.right, where);
    });
  });
});
