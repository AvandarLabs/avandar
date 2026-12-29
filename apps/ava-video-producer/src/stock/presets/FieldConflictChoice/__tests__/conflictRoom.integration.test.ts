/** Every word stays on its card and clear of the marks, under every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { getOverlap } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getChosenSides,
  INPUT_NAMES,
  INPUTS,
  readFrame,
  themeNames,
} from "./conflictStage";

const MARKS = ["data-choice-rail", "data-choice-bracket", "data-review-field"];
/** How far a hand-drawn line may stray from the one it stands for. */
const STRAY = 3;

themeNames.forEach((themeName) => {
  test(`every word stays on its card and the canvas under ${themeName}`, () => {
    INPUT_NAMES.forEach((name) => {
      [60, 150].forEach((frame) => {
        const { texts, cards } = readFrame({ name, frame, themeName });
        const boxes = texts.map(getLetterBoxFromDrawnText);
        boxes.forEach((box, index) => {
          const place = `${name} f${frame}: ${texts[index].label}`;
          assert.ok(box.left >= 0 && box.right <= 960, place);
          assert.ok(box.top >= 0 && box.bottom <= 600, place);
          boxes.slice(index + 1).forEach((other) => {
            assert.equal(getOverlap(box, other), undefined, place);
          });
        });
        cards.forEach(({ box, texts: words }) => {
          words.map(getLetterBoxFromDrawnText).forEach((word, index) => {
            const place = `${name} f${frame}: ${words[index].label}`;
            assert.ok(word.left >= box.left && word.right <= box.right, place);
            assert.ok(word.top >= box.top && word.bottom <= box.bottom, place);
          });
        });
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`no mark of a decision stands on a word under ${themeName}`, () => {
    const slack = /rough|wildest/.test(themeName) ? STRAY : 0;
    INPUT_NAMES.forEach((name) => {
      [42, 60, 77, 91, 150].forEach((frame) => {
        const { texts, ink } = readFrame({ name, frame, themeName });
        const marks = ink.filter(({ data }) => {
          return MARKS.some((mark) => {
            return mark in data;
          });
        });
        assert.ok(frame < 60 || marks.length > 0, name);
        marks.forEach((mark) => {
          const line = {
            ...mark,
            top: mark.top + slack,
            bottom: mark.bottom - slack,
          };
          texts.forEach((text) => {
            const letters = getLetterBoxFromDrawnText(text);
            const place = `${name} f${frame}: ${text.label}`;
            assert.equal(getOverlap(line, letters), undefined, place);
          });
        });
      });
    });
  });
});

test("a value passed over keeps its words at full strength on a quieter card", () => {
  (["default", "right winners in brackets"] as const).forEach((name) => {
    const { cards, ink } = readFrame({ name, frame: 150 });
    const sides = getChosenSides(name);
    const losers = cards.filter(({ row, source }) => {
      return sides[row] >= 0 && sides[row] !== source;
    });
    assert.ok(losers.length > 0, name);
    losers.forEach(({ row, source, opacity, texts }) => {
      assert.equal(opacity, 1, name);
      assert.ok(texts.length > 1, name);
      texts.forEach((text) => {
        text.lines.forEach((line) => {
          assert.equal(line.opacity, 1, `${name}: ${text.label}`);
        });
      });
      const [surface] = ink.filter(({ data }) => {
        return (
          data["data-field"] === INPUTS[name].fields[row].id &&
          data["data-candidate-source"] === INPUTS[name].sources[source].id
        );
      });
      assert.ok(surface.opacity < 1, `${name}: as strong as the result`);
    });
  });
});
