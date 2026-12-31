import assert from "node:assert/strict";
import test from "node:test";
import { valNotEq } from "@avandar/utils";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getUnion,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  getTableTexts,
  getTexts,
  GRID_INPUTS,
  GRID_NAMES,
  gridStage,
} from "./gridStage";

const { drawShot, getMarkedInk, getTheme, paintThemes } = gridStage;
/** The marks that stand for blanks belong to the words over them. */
const BLANK_MARKS = /<rect data-literal-underline=""[^>]*><\/rect>/gu;
/** Words of these fixtures hold letters only Classic's font can draw. */
const CLASSIC_ONLY = ["dense", "denseRuled", "denseTagged"];

function _isDrawable({
  name,
  themeName,
}: Readonly<{ name: string; themeName: string }>): boolean {
  return !(CLASSIC_ONLY.includes(name) && /studio/u.test(themeName));
}

GRID_NAMES.forEach((name) => {
  test(`no words run into words, evidence, borders or links: ${name}`, () => {
    const input = GRID_INPUTS[name];
    paintThemes
      .filter((themeName) => {
        return _isDrawable({ name, themeName });
      })
      .forEach((themeName) => {
        [30, 69, 118, 150].forEach((frame) => {
          const shot = { frame, input, themeName };
          const markup = drawShot(shot).replace(BLANK_MARKS, "");
          const where = `${name} ${themeName} f${frame}`;
          assert.deepEqual(listWordClashes({ markup }), [], where);
          const page = getUnion(
            getMarkedInk({ ...shot, name: "data-source-page" }),
          )!;
          const lanes = getMarkedInk({
            ...shot,
            name: "data-whitespace-corridor",
          });
          getTexts(shot).forEach((text) => {
            const label = `${where} ${text.label}`;
            assert.ok(
              !isOverlapping(text, page) || isInside(text, page),
              label,
            );
            lanes.forEach((lane) => {
              assert.ok(!isOverlapping(text, lane), label);
            });
          });
        });
      });
  });
});

test("the words of a cell stay in their cell on the page and in the table", () => {
  const input = GRID_INPUTS.full;
  paintThemes.forEach((themeName) => {
    const shot = { frame: 150, input, themeName };
    const words = getTableTexts(shot);
    const onPage = getTexts(shot).filter(({ left, top }) => {
      return left < 460 && top > 200;
    });
    assert.equal(words.length, onPage.length, themeName);
    [
      { texts: onPage, x: 52 },
      { texts: words, x: 508 },
    ].forEach(({ texts, x }) => {
      texts.forEach(({ left, right, top, bottom, label }) => {
        const column = Math.floor((left - x) / 100);
        const row = Math.floor((top - 290) / 64);
        const cell = x + 100 * column;
        assert.ok(left >= cell && right <= cell + 100, `${themeName} ${label}`);
        assert.ok(
          bottom <= (row < 0 ? 290 : 290 + 64 * (row + 1)),
          `${themeName} ${label}`,
        );
      });
    });
  });
});

test("every part stays on the stage and off its neighbor", () => {
  paintThemes.forEach((themeName) => {
    const shot = { frame: 150, input: GRID_INPUTS.full, themeName };
    const [page, table] = ["data-source-page", "data-result-cell"].map(
      (name) => {
        return getUnion(getMarkedInk({ ...shot, name }))!;
      },
    );
    assert.ok(page.left >= 0 && page.bottom <= 600, themeName);
    assert.ok(table.right <= 960 && table.bottom <= 600, themeName);
    assert.ok(table.left - page.right >= 30, themeName);
    const evidence = getUnion(
      getMarkedInk({ ...shot, name: "data-evidence" }),
    )!;
    assert.ok(isInside(evidence, page), themeName);
  });
});

test("every word is readable in any theme", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "fullTagged", "fullWhitespace"] as const).forEach((name) => {
      [30, 69, 107, 150].forEach((frame) => {
        const input = GRID_INPUTS[name];
        const markup = drawShot({ frame, input, themeName });
        // A value that begins with a blank is read by the color of its mark.
        const faint = listFaintWords({ markup, ground }).filter(({ label }) => {
          return !label.startsWith(" ");
        });
        assert.deepEqual(faint, [], `${name} ${themeName} f${frame}`);
      });
    });
  });
});

test("the evidence can be seen, and steps back behind the table", () => {
  INK_THEMES.filter(valNotEq("clear-colors")).forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed", "whitespace"] as const).forEach((name) => {
      const getStrongest = ({
        mark,
        frame,
      }: Readonly<{ mark: string; frame: number }>): number => {
        const ink = getMarkedInk({
          frame,
          input: GRID_INPUTS[name],
          themeName,
          name: mark,
        });
        return Math.max(
          ...ink.map(({ color, opacity }) => {
            return getPaintedContrast({ fill: color, opacity, ground });
          }),
        );
      };
      const where = `${name} ${themeName}`;
      const held = getStrongest({ mark: "data-trace", frame: 83 });
      const settled = getStrongest({ mark: "data-trace", frame: 150 });
      assert.ok(held >= 1.45, where);
      assert.ok(settled >= 1.2 && settled < held, where);
      assert.ok(
        settled < getStrongest({ mark: "data-result-cell", frame: 150 }),
        where,
      );
    });
  });
});
