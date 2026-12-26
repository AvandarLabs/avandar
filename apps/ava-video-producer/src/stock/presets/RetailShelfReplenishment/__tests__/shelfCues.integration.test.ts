import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { DEFAULT_INPUT } from "../RetailShelfReplenishment.fixtures";
import { readShelfFrame } from "./readShelfFrame";
import { SHELF_INPUTS, SHELF_STAGE } from "./shelfStage";

test("nothing of the shop is painted before f12, and all of it by f24", () => {
  SHELF_STAGE.themeNames.forEach((themeName) => {
    const getOpacity = (frame: number): number => {
      const markup = SHELF_STAGE.draw({
        input: DEFAULT_INPUT,
        frame,
        themeName,
      });
      return Number(markup.match(/^<svg><g opacity="([^"]+)">/)?.[1]);
    };
    assert.equal(getOpacity(11.75), 0, themeName);
    assert.ok(getOpacity(12) > 0, themeName);
    assert.equal(getOpacity(24), 1, themeName);
  });
});

SHELF_STAGE.themeNames.forEach((themeName) => {
  test(`one rim shows the first gap from f16, with and without a slip, under ${themeName}`, () => {
    [true, false].forEach((showOrderSlip) => {
      const draw = (frame: number): string => {
        return SHELF_STAGE.draw({
          input: { ...DEFAULT_INPUT, showOrderSlip },
          frame,
          themeName,
        });
      };
      assert.doesNotMatch(draw(15.75), /data-slot-cue/);
      const cue = draw(16).match(/<(?:rect|g) data-slot-cue="true"[^>]*>/g);
      assert.equal(cue?.length, 1);
      assert.doesNotMatch(cue[0], /\sopacity="0"/);
      assert.match(
        draw(24),
        /<(?:rect|g) data-slot-cue="true"[^>]*\sopacity="1"/,
      );
      assert.doesNotMatch(draw(47), /data-slot-cue/);
      assert.equal(/data-order-slip/.test(draw(24)), showOrderSlip);
    });
  });
});

test("the rim is around the place the retailer points at", () => {
  SHELF_INPUTS.forEach(({ id, input }) => {
    const markup = SHELF_STAGE.draw({ input, frame: 24 });
    const [, x, y] = markup.match(
      /<rect data-slot-cue="true" x="([^"]+)" y="([^"]+)" width="32" height="37"/,
    )!;
    const { hand } = readShelfFrame(markup).retailer;
    assert.equal(hand.x, Number(x) + 16 + 12, id);
    assert.equal(hand.y, Number(y) + 18.5, id);
  });
});

test("the rim fades out once the slip is placed", () => {
  SHELF_STAGE.themeNames.forEach((themeName) => {
    const strengths = getQuarterFrames({ from: 30, to: 47 }).map((frame) => {
      const rim = SHELF_STAGE.draw({
        input: DEFAULT_INPUT,
        frame,
        themeName,
      }).match(/data-slot-cue="true"[^>]*\sopacity="([^"]+)"/);
      return Number(rim?.[1] ?? 0);
    });
    assert.equal(strengths[0], 1, themeName);
    assert.equal(strengths[strengths.length - 1], 0, themeName);
    strengths.slice(1).forEach((strength, index) => {
      assert.ok(strength <= strengths[index], `${themeName}: it comes back`);
    });
    const numFading = strengths.filter((strength) => {
      return strength > 0 && strength < 1;
    }).length;
    assert.ok(numFading >= 4 || themeName === "zero-tempo", themeName);
  });
});
