import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { SNAPSHOT_INPUTS, snapshotStage } from "./snapshotStage";

const { draw, getTheme, paintThemes } = snapshotStage;

/** The least room between the card's edge and every word in it. */
const INSET = 12;
const NAMES = ["default", "minimum", "dense", "changed", "oneCell"] as const;

/** The published card, as wide as its closed outline is painted. */
function _getCard(markup: string): Box {
  const card = getUnion(
    getPaintedInkFromMarkup(markup).filter(({ data }) => {
      return data["data-published-card"] !== undefined;
    }),
  );
  assert.ok(card);
  return card;
}

NAMES.forEach((name) => {
  test(`no words run into words, lines or the edge in any theme: ${name}`, () => {
    const input = SNAPSHOT_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [28, 60, 80, 112, 123, 165].forEach((frame) => {
        const clashes = listWordClashes({
          markup: draw({ frame, input, themeName }),
        });
        assert.deepEqual(clashes, [], `${themeName} f${frame}`);
      });
    });
  });
});

test("everything in the card stays 12 units off its edges", () => {
  paintThemes.forEach((themeName) => {
    NAMES.forEach((name) => {
      const input = SNAPSHOT_INPUTS[name];
      const markup = draw({ frame: 134, input, themeName });
      const card = _getCard(markup);
      const words = getWordsFromMarkup(markup).filter((word) => {
        return isOverlapping(word, card);
      });
      assert.ok(words.length >= 3, `${themeName} ${name}`);
      // Half of the outline lies inside the box it is drawn around.
      const line = 1.25;
      words.forEach((word) => {
        const where = `${themeName} ${name} ${word.label}`;
        assert.ok(word.left - card.left >= INSET - line, where);
        assert.ok(card.right - word.right >= INSET - line, where);
        assert.ok(word.top - card.top >= INSET - line, where);
        assert.ok(card.bottom - word.bottom >= INSET - line, where);
      });
    });
  });
});

test("a chosen row and its copy share one baseline when nothing is reordered", () => {
  paintThemes.forEach((themeName) => {
    const words = getWordsFromMarkup(
      draw({ frame: 150, input: SNAPSHOT_INPUTS.default, themeName }),
    );
    const getBottoms = (label: string): number[] => {
      return words
        .filter((word) => {
          return word.label === label;
        })
        .map(({ bottom }) => {
          return bottom;
        });
    };
    ["West", "East", "8"].forEach((label) => {
      const [source, copy] = getBottoms(label);
      assert.equal(source, copy, `${themeName} ${label}`);
    });
    const [edited] = getBottoms("15");
    const [kept] = getBottoms("12");
    assert.ok(Math.abs(edited - kept) < 1, themeName);
  });
});

test("every word is readable on its own cell in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [43, 65, 112, 123, 165].forEach((frame) => {
      const input = SNAPSHOT_INPUTS.default;
      const markup = draw({ frame, input, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(listFaintWords({ markup, ground }), [], where);
    });
  });
});
