/** Room around every pose, and what the criterion link touches. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getInputNames,
  getWords,
  INPUTS,
  readFrame,
  themeNames,
} from "./selectionStage";

const SAFE_AREA = { left: 32, top: 32, right: 928, bottom: 568 };

themeNames.forEach((themeName) => {
  test(`every pose keeps to the safe area and apart under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      [30, 48, 62, 66, 70, 74, 80, 86, 90, 96, 103, 110, 118, 148].forEach(
        (frame) => {
          const read = readFrame({ frame, input, themeName });
          const where = `${name} f${frame}`;
          read.ink.forEach((box) => {
            assert.ok(isInside(box, SAFE_AREA), JSON.stringify([where, box]));
          });
          const { rejected, replacement, texts, link } = read;
          assert.ok(rejected);
          if (replacement) {
            assert.ok(!isOverlapping(rejected, replacement), where);
          }
          const words = texts.map(({ label }) => {
            return { label, ...getWords(read, label)! };
          });
          words.forEach((word, index) => {
            words.slice(index + 1).forEach((other) => {
              assert.ok(
                word.label === other.label || !isOverlapping(word, other),
                `${where}: ${word.label} on ${other.label}`,
              );
            });
            assert.ok(!link || !isOverlapping(word, link), where);
          });
          // Marks stand between the status and the name.
          read.ink
            .filter(({ data }) => {
              return "data-selection-marker" in data;
            })
            .forEach((mark) => {
              words.forEach((word) => {
                assert.ok(
                  !isOverlapping(mark, word),
                  `${where}: a mark on ${word.label}`,
                );
              });
            });
        },
      );
    });
  });
});

themeNames.forEach((themeName) => {
  test(`the link runs from the criterion to the slot under ${themeName}`, () => {
    getInputNames(themeName).forEach((name) => {
      const input = INPUTS[name];
      const at = (frame: number) => {
        return readFrame({ frame, input, themeName });
      };
      assert.equal(at(103.75).link, undefined, name);
      if (!input.showCriterionLink) {
        assert.equal(at(118).link, undefined, name);
        return;
      }
      // Only the length of the line differs between the inputs.
      const frames =
        name === "default"
          ? getQuarterFrames({ from: 104, to: 117 })
          : [104, 109, 113, 117];
      const drawn = frames.map((frame) => {
        const { link } = at(frame);
        assert.ok(link, `${name} f${frame}`);
        return link.bottom - link.top;
      });
      drawn.slice(1).forEach((length, index) => {
        assert.ok(length >= drawn[index] - 1e-9, name);
      });
      const held = at(118);
      const { link, slot } = held;
      const criterion = getWords(held, input.criterion);
      assert.ok(link && slot && criterion);
      const gap = link.top - criterion.bottom;
      // A label in a script without measured ink reserves its deepest tail.
      assert.ok(
        gap >= 0 && gap <= (name === "dense" ? 8 : 2),
        `${name} ${gap}`,
      );
      assert.ok(Math.abs(link.bottom - slot.top) <= 2, name);
      assert.equal(at(117).link!.bottom, link.bottom);
    });
  });
});
