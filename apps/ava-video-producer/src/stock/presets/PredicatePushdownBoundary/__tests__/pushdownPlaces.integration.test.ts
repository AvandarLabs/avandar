import assert from "node:assert/strict";
import test from "node:test";
import {
  getWordContrastsFromMarkup,
  listFaintWords,
} from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  type Word,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  BORDER_X,
  PUSHDOWN_INPUT_NAMES,
  PUSHDOWN_INPUTS,
  pushdownStage,
} from "./pushdownStage";

const { draw, getTheme, paintThemes } = pushdownStage;

/** What the films show while they look closely, in the stage's own units. */
const FILM = {
  top: 158,
  bottom: 492,
  /** The left edge while they look at the query. */
  query: 238,
  /** The right edge while they look at the source. */
  source: 707,
};

/** The boxes of everything painted under a mark, by the mark's value. */
function _getBoxes({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): Map<string, Box> {
  const ink = getPaintedInkFromMarkup(markup);
  const values = ink.flatMap(({ data }) => {
    const value = data[`data-${name}`];
    return value === undefined ? [] : [value];
  });
  return new Map(
    [...new Set(values)].map((value) => {
      const box = getUnion(
        ink.filter(({ data }) => {
          return data[`data-${name}`] === value;
        }),
      );
      assert.ok(box);
      return [value, box];
    }),
  );
}

function _getWord({
  markup,
  label,
}: Readonly<{ markup: string; label: string }>): Word {
  const word = getWordsFromMarkup(markup).find((other) => {
    return other.label === label;
  });
  assert.ok(word, label);
  return word;
}

test("copies keep off each other, off other rows and off words on their way", () => {
  ["classic", "slow-tempo", "wildest-lines", "avandar"].forEach((themeName) => {
    PUSHDOWN_INPUT_NAMES.forEach((name) => {
      const input = PUSHDOWN_INPUTS[name];
      for (let frame = 88; frame <= 119; frame += 1.75) {
        const where = `${themeName} ${name} f${frame}`;
        const markup = draw({ frame, input, themeName });
        const copies = _getBoxes({ markup, name: "transfer-row" });
        const rows = _getBoxes({ markup, name: "source-row" });
        [...copies].forEach(([id, copy], index) => {
          [...copies].slice(index + 1).forEach(([other, box]) => {
            assert.ok(!isOverlapping(copy, box), `${where} ${id} ${other}`);
          });
          [...rows].forEach(([other, row]) => {
            if (other !== id) {
              assert.ok(!isOverlapping(copy, row), `${where} ${id} ${other}`);
            }
          });
        });
      }
    });
  });
});

test("a copy follows its row's height until it is wholly over the border", () => {
  const input = PUSHDOWN_INPUTS.default;
  for (let frame = 88; frame <= 118; frame += 0.85) {
    const markup = draw({ frame, input });
    const rows = _getBoxes({ markup, name: "source-row" });
    [..._getBoxes({ markup, name: "transfer-row" })].forEach(([id, copy]) => {
      const row = rows.get(id);
      assert.ok(row);
      const drift = copy.top + copy.bottom - row.top - row.bottom;
      if (copy.left < BORDER_X) {
        assert.ok(Math.abs(drift) < 0.02, `f${frame} ${id} ${drift}`);
      }
    });
  }
});

test("copies close up from the first place, in the order of their rows", () => {
  PUSHDOWN_INPUT_NAMES.forEach((name) => {
    const markup = draw({ frame: 119, input: PUSHDOWN_INPUTS[name] });
    const rows = [..._getBoxes({ markup, name: "source-row" })];
    const copies = [..._getBoxes({ markup, name: "transfer-row" })];
    const ids = copies.map(([id]) => {
      return id;
    });
    const inOrder = rows.flatMap(([id]) => {
      return ids.includes(id) ? [id] : [];
    });
    assert.deepEqual(ids, inOrder, name);
    copies.forEach(([id, copy], index) => {
      const [, place] = rows[index];
      const drift = copy.top + copy.bottom - place.top - place.bottom;
      assert.ok(Math.abs(drift) < 0.02, `${name} ${id} ${drift}`);
    });
  });
});

test("the condition docks over the column of the values, with its unit", () => {
  paintThemes.forEach((themeName) => {
    const input = PUSHDOWN_INPUTS.default;
    const markup = draw({ frame: 65, input, themeName });
    const [badge] = [..._getBoxes({ markup, name: "predicate" }).values()];
    const value = _getWord({ markup, label: "7" });
    const head = _getWord({ markup, label: "Recorded items" });
    const words = _getWord({ markup, label: ">= 5 items" });
    assert.ok(badge.left < value.left && value.right < badge.right, themeName);
    assert.ok(Math.abs(words.left - value.left) < 2.5, themeName);
    assert.ok(Math.abs(head.left - value.left) < 2.5, themeName);
    assert.ok(badge.bottom < head.top && head.bottom < value.top, themeName);
  });
});

test("values are at least as large as the counts", () => {
  paintThemes.forEach((themeName) => {
    const input = PUSHDOWN_INPUTS.default;
    const markup = draw({ frame: 150, input, themeName });
    const texts = getWordContrastsFromMarkup({ markup, ground: "#000000" });
    const getSize = (label: string): number => {
      const text = texts.find((other) => {
        return other.label === label;
      });
      assert.ok(text, label);
      return text.fontSize;
    };
    assert.ok(getSize("7") >= getSize("2 records"), themeName);
  });
});

test("the films show condition, border, copies and numbers uncut", () => {
  const input = PUSHDOWN_INPUTS.default;
  const markup = draw({ frame: 150, input });
  const words = getWordsFromMarkup(markup);
  const seen = words.filter(({ label, top }) => {
    return top > FILM.top || /records|items|source$/u.test(label);
  });
  assert.ok(seen.length >= 15);
  seen.forEach((word) => {
    assert.ok(word.top >= FILM.top && word.bottom <= FILM.bottom, word.label);
    [FILM.query, FILM.source].forEach((edge) => {
      assert.ok(word.right <= edge || word.left >= edge, word.label);
    });
  });
  [..._getBoxes({ markup, name: "transfer-row" }).values()].forEach((copy) => {
    assert.ok(copy.left > FILM.query && copy.right < FILM.source);
  });
  const [badge] = [..._getBoxes({ markup, name: "predicate" }).values()];
  assert.ok(badge.top >= FILM.top && badge.left >= FILM.query);
  const [border] = [..._getBoxes({ markup, name: "boundary" }).values()];
  assert.ok(border.top <= FILM.top && border.bottom > 440);
});

test("every word is readable, also in a row that stays out", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "dense", "noMatch"] as const).forEach((name) => {
      [37, 64, 91, 122, 165].forEach((frame) => {
        const input = PUSHDOWN_INPUTS[name];
        const markup = draw({ frame, input, themeName });
        const where = `${themeName} ${name} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});
