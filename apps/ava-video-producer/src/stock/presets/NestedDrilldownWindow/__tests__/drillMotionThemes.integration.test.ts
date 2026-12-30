import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  DRILL_INPUT_NAMES,
  DRILL_INPUTS,
  drillStage,
  getCards,
} from "./drillStage";
import { listCardClashes } from "./listCardClashes";
import type { Box } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Input } from "../NestedDrilldownWindow.schema";

const { draw, timingThemes } = drillStage;

test("cards also stay apart under every timing and in the heaviest lines", () => {
  const themes = [
    ...timingThemes.slice(1),
    ...["thickest-lines", "wildest-lines", "rough-lines", "heavy-stroke"],
  ].filter((themeName) => {
    return drillStage.themeNames.includes(themeName);
  });
  (["lastColumn", "sixInGroup"] as const).forEach((name) => {
    const input = DRILL_INPUTS[name];
    themes.forEach((themeName) => {
      getQuarterFrames({ from: 39, to: 125 })
        .filter((frame) => {
          return Number.isInteger(frame / 1.25);
        })
        .forEach((frame) => {
          assert.deepEqual(
            listCardClashes({ frame, input, themeName }),
            [],
            `${name} ${themeName} f${frame}`,
          );
        });
    });
  });
});

/** The most of its way a card goes in a quarter of a frame. */
const MOST_GAIN = 0.12;

/** The four numbers that tell where a card is. */
function _getSides({ left, top, right, bottom }: Readonly<Box>): number[] {
  return [left, top, right, bottom];
}

test("each card only moves on towards its next place, and never jumps", () => {
  (["default", "lastColumn"] as const).forEach((name) => {
    const input = DRILL_INPUTS[name];
    timingThemes.forEach((themeName) => {
      [
        [39, 66],
        [91, 124],
      ].forEach(([from, to]) => {
        const steps = getQuarterFrames({ from, to }).map((frame) => {
          return getCards(draw({ frame, input, themeName }));
        });
        const last = steps[steps.length - 1];
        [...last].forEach(([id, end]) => {
          const start = steps[0].get(id)!;
          _getSides(end).forEach((side, index) => {
            const direction = Math.sign(side - _getSides(start)[index]);
            const path = steps.map((cards) => {
              return _getSides(cards.get(id)!)[index];
            });
            path.slice(1).forEach((value, step) => {
              const gained = (value - path[step]) * direction;
              const isJump = gained > MOST_GAIN * Math.abs(path[0] - side);
              const where = `${name} ${themeName} ${id} ${from + step / 4}`;
              assert.ok(
                direction === 0
                  ? Math.abs(value - side) < 1e-6
                  : gained >= -1e-6 && !(isJump && gained > 1),
                where,
              );
            });
          });
        });
      });
    });
  });
});

test("context and frame style change neither the records nor their paths", () => {
  DRILL_INPUT_NAMES.forEach((name) => {
    const input = DRILL_INPUTS[name];
    const [first, ...others] = [
      { retainContext: true, selectionStyle: "window" },
      { retainContext: false, selectionStyle: "window" },
      { retainContext: true, selectionStyle: "inset-frame" },
      { retainContext: false, selectionStyle: "inset-frame" },
    ].map((options) => {
      return [38, 50, 57, 66, 90, 95, 104, 113, 124].map((frame) => {
        return [
          ...getCards(
            draw({ frame, input: { ...input, ...options } as Input }),
          ),
        ];
      });
    });
    others.forEach((cards) => {
      assert.deepEqual(cards, first, name);
    });
  });
});
