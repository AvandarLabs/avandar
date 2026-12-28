import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  FEEDBACK_INPUTS,
  feedbackStage,
  getCuesFromInput,
  PAINT_THEMES,
} from "./feedbackStage";
import type { Input } from "../FeedbackRefinement.schema";

const { draw } = feedbackStage;

/** Everything painted of the marks with a data name, as one box. */
function _getMark({
  markup,
  name,
  value,
}: Readonly<{ markup: string; name: string; value?: string }>):
  | Box
  | undefined {
  return getUnion(
    getPaintedInkFromMarkup(markup).filter(({ data }) => {
      return value === undefined
        ? data[name] !== undefined
        : data[name] === value;
    }),
  );
}

/** The letters of each text with one of these labels, in canvas units. */
function _getLetters({
  markup,
  labels,
}: Readonly<{ markup: string; labels: readonly string[] }>): Box[] {
  return getDrawnStockPaintFromMarkup(markup)
    .texts.filter(({ label }) => {
      return labels.includes(label);
    })
    .map(getLetterBoxFromDrawnText);
}

function _assertClear({
  frame,
  input,
  themeName,
}: Readonly<{ frame: number; input: Input; themeName: string }>): void {
  const markup = draw({ frame, input, themeName });
  const where = `${themeName} f${frame}`;
  const letters = getDrawnStockPaintFromMarkup(markup).texts.map(
    getLetterBoxFromDrawnText,
  );
  letters.forEach((box, index) => {
    const seen = `${where} ${JSON.stringify(box)}`;
    assert.ok(box.left >= 0 && box.right <= 960, seen);
    assert.ok(box.top >= 0 && box.bottom <= 600, seen);
    letters.slice(index + 1).forEach((other) => {
      assert.ok(!isOverlapping(box, other), `${seen} ${JSON.stringify(other)}`);
    });
  });
  const card = _getMark({ markup, name: "data-draft" });
  assert.ok(card, where);
  [0, 1].forEach((round) => {
    const note = _getMark({
      markup,
      name: "data-feedback-round",
      value: String(round),
    });
    if (!note) {
      return;
    }
    const box = { left: 0, top: 0, right: 960, bottom: 600 };
    assert.ok(isInside(note, box), where);
    assert.ok(getDistance(note, card) >= 4, `${where} note ${round} / card`);
    const [text] = _getLetters({
      markup,
      labels: [input.rounds[round].feedback],
    });
    assert.ok(text, where);
  });
}

test("no words, card or note run into each other in any theme", () => {
  Object.entries(FEEDBACK_INPUTS).forEach(([name, input]) => {
    const { trips, done } = getCuesFromInput(input);
    const cues = trips.flatMap(({ start, review, commit }) => {
      return [start, review, (review + commit) / 2, commit, commit + 6];
    });
    const frames = [20, ...cues, done, done + 4, 160];
    const themes =
      name === "default" || name === "twoRounds" ? ["classic"] : PAINT_THEMES;
    themes.forEach((themeName) => {
      frames.forEach((frame) => {
        _assertClear({ frame, input, themeName });
      });
    });
  });
});

test("the caption hangs from the card and no note passes over it", () => {
  Object.values(FEEDBACK_INPUTS).forEach((input) => {
    const { done, finalX } = getCuesFromInput(input);
    PAINT_THEMES.forEach((themeName) => {
      const [caption] = _getLetters({
        markup: draw({ frame: 160, input, themeName }),
        labels: [input.finalLabel],
      });
      assert.ok(caption, themeName);
      const card = _getMark({
        markup: draw({ frame: 160, input, themeName }),
        name: "data-draft",
      });
      assert.ok(card, themeName);
      const gap = caption.top - card.bottom;
      assert.ok(gap >= 4 && gap <= 24, `${themeName}: ${gap} under the card`);
      const middle = (caption.left + caption.right) / 2;
      assert.ok(
        Math.abs(middle - finalX - 150) <= 16,
        `${themeName} ${middle}`,
      );
    });
  });
  // The last note leaves the very place the caption takes.
  [
    FEEDBACK_INPUTS.twoRounds,
    FEEDBACK_INPUTS.twoRoundsWithoutTrail,
    FEEDBACK_INPUTS.symbols,
  ].forEach((input) => {
    feedbackStage.themeNames.forEach((themeName) => {
      const frames =
        themeName === "classic" || themeName.includes("ing-")
          ? getQuarterFrames({ from: 144, to: 162 })
          : [146, 147, 148, 150, 152, 154, 156];
      frames.forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const [caption] = _getLetters({ markup, labels: [input.finalLabel] });
        const notes = ["0", "1"].flatMap((value) => {
          return _getMark({ markup, name: "data-feedback-round", value }) ?? [];
        });
        notes.forEach((note) => {
          assert.ok(
            !caption || getDistance(caption, note) >= 4,
            `${themeName} f${frame} ${JSON.stringify([caption, note])}`,
          );
        });
        assert.ok(
          notes.length < 2 || getDistance(notes[0], notes[1]) >= 4,
          `${themeName} f${frame} ${JSON.stringify(notes)}`,
        );
      });
    });
  });
});

test("the draft and the note stay inside their own shapes", () => {
  [
    FEEDBACK_INPUTS.changed,
    FEEDBACK_INPUTS.dense,
    FEEDBACK_INPUTS.symbols,
  ].forEach((input) => {
    const { trips } = getCuesFromInput(input);
    PAINT_THEMES.forEach((themeName) => {
      trips.forEach(({ review, commit }, round) => {
        const { draft, revised, feedback } = input.rounds[round];
        [
          { frame: review, copy: draft },
          { frame: commit, copy: revised },
        ].forEach(({ frame, copy }) => {
          const markup = draw({ frame, input, themeName });
          const where = `${themeName} f${frame}`;
          const [text] = _getLetters({ markup, labels: [copy] });
          const card = _getMark({ markup, name: "data-draft" });
          assert.ok(text && card && isInside(text, card), `${where} ${copy}`);
          const value = String(round);
          const note = _getMark({ markup, name: "data-feedback-round", value });
          const words = _getLetters({ markup, labels: [feedback] }).at(-1);
          assert.ok(
            note && words && isInside(words, note),
            `${where} ${JSON.stringify([words, note])}`,
          );
        });
      });
    });
  });
});
