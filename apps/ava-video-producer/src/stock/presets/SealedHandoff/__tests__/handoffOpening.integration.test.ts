/** The title says opened when, and only when, the brief can be read. */
import assert from "node:assert/strict";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getBriefLetters } from "../getBriefLetters";
import {
  getBriefTexts,
  getTheme,
  INPUTS,
  readFrame,
  testUnderEveryTheme,
} from "./handoffStage";
import { isBriefReadable } from "./isBriefReadable";
import type { DrawnText } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import type { Input } from "../SealedHandoff.schema";

/** The number of letters of a text that leave ink. */
function _getNumLetters({ label }: Readonly<DrawnText>): number {
  return label.replace(/\s/g, "").length;
}

testUnderEveryTheme(
  "the letters the title waits for are the painted ones",
  (themeName) => {
    const role = getTheme(themeName).semantic.text.graphic.data;
    (["default", "one line", "dense", "changed"] as const).forEach((name) => {
      const input: Input = { ...INPUTS[name], revealRule: "recipient" };
      const frame = readFrame({ frame: 150, input, themeName });
      const texts = getBriefTexts({ frame, input });
      const letters = getBriefLetters({ brief: input.brief, role });
      const rest = texts.reduce((remaining, text) => {
        const numLetters = _getNumLetters(text);
        const ink = getUnion(remaining.slice(0, numLetters));
        assert.ok(ink, `${name}: no letters for ${text.label}`);
        const painted = getLetterBoxFromDrawnText(text);
        const { x, y } = frame.offset;
        const place = `${name}: ${JSON.stringify({ ink, painted, x, y })}`;
        // A letter may lean a little out of its own place in the line.
        const lean = 0.05 * text.fontSize;
        assert.ok(Math.abs(ink.left + x - painted.left) <= 2, place);
        assert.ok(ink.right + x <= painted.right + lean, place);
        assert.ok(ink.top + y >= painted.top - lean, place);
        assert.ok(ink.bottom + y <= painted.bottom + lean, place);
        return remaining.slice(numLetters);
      }, letters);
      assert.equal(rest.length, 0, `${name}: letters nobody painted`);
    });
  },
);

testUnderEveryTheme(
  "the title says opened once every line can be read",
  (themeName) => {
    (["default", "one line", "dense"] as const).forEach((name) => {
      const input = INPUTS[name];
      // No title may repeat another one, or it could not be told which it is.
      const copy = { ...input.copy, received: "Received", opened: "Opened" };
      const states = Array.from({ length: 18 }, (_, index) => {
        const at = 124 + index;
        const frame = readFrame({
          frame: at,
          input: { ...input, copy },
          themeName,
        });
        return {
          at,
          isReadable: isBriefReadable({ frame, input, themeName }),
          isOpened: frame.markup.includes('aria-label="Opened"'),
          isReceived: frame.markup.includes('aria-label="Received"'),
        };
      });
      const place = `${name}: ${JSON.stringify(states)}`;
      const [readableAt, openedAt] = (["isReadable", "isOpened"] as const).map(
        (key) => {
          return states.find((state) => {
            return state[key];
          })?.at;
        },
      );
      assert.ok(readableAt !== undefined && readableAt > 125, place);
      assert.ok(readableAt <= 141, `${place}: late`);
      // The title leaves room for a hand's wobble, wherever the lines went. So
      // there it may be one frame behind them, but never ahead.
      const { roughness } = getTheme(themeName).semantic.sketch.shape;
      const wait = openedAt! - readableAt;
      assert.ok(roughness > 0 ? [0, 1].includes(wait) : wait === 0, place);
      states.forEach(({ at, isOpened, isReceived }) => {
        assert.equal(isOpened, at >= openedAt!, place);
        assert.equal(isReceived, at < openedAt!, place);
      });
    });
  },
);

testUnderEveryTheme(
  "the title waits for the outline of a flap, and no longer than that",
  (themeName) => {
    const { roughness } = getTheme(themeName).semantic.sketch.shape;
    const input: Input = {
      ...INPUTS.default,
      brief: [{ id: "one-letter", line: "A" }],
    };
    // Tenths of a frame, as outlines are narrower than a flap moves in one.
    const states = Array.from({ length: 101 }, (_, index) => {
      const at = 129 + index / 10;
      const frame = readFrame({ frame: at, input, themeName });
      return {
        at,
        isReadable: isBriefReadable({ frame, input, themeName }),
        isOpened: frame.markup.includes(`aria-label="${input.copy.opened}"`),
      };
    });
    assert.ok(!states[0].isReadable && states[100].isReadable, "no opening");
    states.forEach(({ at, isReadable, isOpened }) => {
      const place = `f${at}: ${JSON.stringify({ isReadable, isOpened })}`;
      assert.ok(isReadable || !isOpened, place);
      // A line drawn by hand may have wandered off the letter, by chance.
      assert.ok(isOpened || !isReadable || roughness > 0, place);
    });
  },
);
