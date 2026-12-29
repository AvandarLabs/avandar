import assert from "node:assert/strict";
import test from "node:test";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getShare, listAmounts } from "./seedReadings";
import { drawSeed } from "./seedStage";
import { forEachCarry, getArmPoints, LARGEST_THEMES } from "./seedWays";

test("an amount on its way stays beside its hand and touches nothing", () => {
  forEachCarry({
    themes: ["reversing-travel", ...LARGEST_THEMES],
    check: ({ place, leaves, lands, input, themeName, name }) => {
      if (!input.showQuantities) {
        return;
      }
      getQuarterFrames({ from: leaves, to: lands - 0.25 }).forEach((frame) => {
        const markup = drawSeed({ frame, input, themeName });
        const where = `${name} ${themeName} ${place} f${frame}`;
        const [amount] = listAmounts({ markup, input });
        const share = getShare({ markup, place })!;
        const middle = (share.left + share.right) / 2;
        assert.ok(amount.left >= middle && amount.left < middle + 24, where);
        assert.ok(amount.bottom <= share.top, `${where} covers its share`);
        assert.ok(share.top - amount.bottom < 60, `${where} is left behind`);
        assert.ok(amount.right <= 960, `${where} leaves the stage`);
        getWordsFromMarkup(markup)
          .filter(({ label, top }) => {
            return label !== amount.label || top !== amount.top;
          })
          .forEach((word) => {
            assert.ok(!isOverlapping(amount, word), `${where} ${word.label}`);
          });
        getPaintedInkFromMarkup(markup)
          .filter(({ data }) => {
            return data["data-seed-hand"] === undefined;
          })
          .forEach((ink) => {
            assert.ok(!isOverlapping(amount, ink), `${where} touches ink`);
          });
        getArmPoints(markup).forEach((point) => {
          assert.ok(!isOverlapping(amount, point), `${where} touches the arm`);
        });
      });
    },
  });
});
