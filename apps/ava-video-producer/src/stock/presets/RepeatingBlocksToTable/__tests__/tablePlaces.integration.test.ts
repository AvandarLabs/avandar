import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getBoxesByMark, getGroupMarkup, getWordsInBox } from "./readTable";
import {
  BUILT_IN_THEMES,
  TABLE_INPUTS,
  tableStage,
  TRAVELING_INPUTS,
} from "./tableStage";
import type { Input } from "../RepeatingBlocksToTable.schema";

const { draw, paintThemes } = tableStage;
test("all lines and cards stay on the stage in any theme", () => {
  paintThemes.forEach((themeName) => {
    Object.entries(TABLE_INPUTS).forEach(([name, input]) => {
      const markup = draw({ input, frame: 128, themeName });
      getPaintedInkFromMarkup(markup).forEach((ink) => {
        const where = `${name} ${themeName}`;
        assert.ok(ink.left >= 0 && ink.right <= 960, where);
        assert.ok(ink.top >= 0 && ink.bottom <= 600, where);
      });
    });
  });
});

test("every section stands beside its own row and none reaches the next", () => {
  paintThemes.forEach((themeName) => {
    Object.entries(TABLE_INPUTS).forEach(([name, input]) => {
      const markup = draw({ input, frame: 128, themeName });
      const table = getGroupMarkup({ markup, mark: "data-result-table" })!;
      const rows = getBoxesByMark({ markup, mark: "data-output-block" });
      const where = `${name} ${themeName}`;
      const tops = input.blocks.map(({ id }) => {
        const row = rows.get(id)!;
        const section = getGroupMarkup({
          markup,
          mark: `data-source-section="${id}"`,
        })!;
        const words = getWordsFromMarkup(section);
        const middle = (row.top + row.bottom) / 2;
        const [heading] = words.slice(input.showBlockNumbers ? 1 : 0);
        assert.ok(
          Math.abs((heading.top + heading.bottom) / 2 - middle) <= 4,
          `${where} ${id} is beside its row`,
        );
        words.forEach(({ right, label }) => {
          assert.ok(right < row.left, `${where} ${label}`);
        });
        return {
          top: Math.min(
            ...words.map((word) => {
              return word.top;
            }),
          ),
          bottom: Math.max(
            ...words.map((word) => {
              return word.bottom;
            }),
          ),
        };
      });
      tops.slice(1).forEach(({ top }, index) => {
        assert.ok(top > tops[index].bottom, `${where} sections overlap`);
      });
      assert.ok(getWordsFromMarkup(table).length > 0, where);
    });
  });
});

test("words that travel stay on one line", () => {
  BUILT_IN_THEMES.forEach((themeName) => {
    TRAVELING_INPUTS.forEach((name) => {
      const input: Input = TABLE_INPUTS[name];
      [66, 128].forEach((frame) => {
        const markup = draw({ input, frame, themeName });
        const words = getDrawnStockPaintFromMarkup(markup).texts;
        const broken = words.filter(({ top, bottom, fontSize }) => {
          return bottom - top > 1.5 * fontSize;
        });
        // Names and labels in both parts, each value twice, and the captions.
        const { blocks, fields } = input;
        const numLeast = 2 * (blocks.length + 1) * (fields.length + 1) - 2;
        assert.ok(words.length >= (frame < 128 ? 1 : numLeast), name);
        assert.deepEqual(broken, [], `${name} ${themeName} f${frame}`);
      });
    });
  });
});

test("each head stands over its own column", () => {
  Object.entries(TABLE_INPUTS).forEach(([name, input]) => {
    const markup = draw({ input, frame: 128 });
    const heads = getBoxesByMark({ markup, mark: "data-output-field" });
    const cells = getBoxesByMark({ markup, mark: "data-output-cell" });
    input.fields.forEach(({ id, label }) => {
      const head = heads.get(id)!;
      const words = getWordsInBox({ markup, box: head }).map((word) => {
        return word.label;
      });
      assert.equal(words.join(""), label, name);
      input.blocks.forEach((block) => {
        const cell = cells.get(`${block.id}:${id}`)!;
        assert.ok(Math.abs(cell.left - head.left) < 1e-6, name);
        assert.ok(Math.abs(cell.right - head.right) < 1e-6, name);
      });
    });
  });
});

test("a row's name and its values share the middle of the row", () => {
  BUILT_IN_THEMES.forEach((themeName) => {
    const markup = draw({
      input: TABLE_INPUTS.default,
      frame: 150,
      themeName,
    });
    getBoxesByMark({ markup, mark: "data-output-block" }).forEach((row) => {
      getWordsInBox({ markup, box: row }).forEach(({ label, top, bottom }) => {
        const distance = (top + bottom - row.top - row.bottom) / 2;
        assert.ok(Math.abs(distance) <= 3, `${themeName} ${label} ${distance}`);
      });
    });
  });
});

test("short words are set at the theme's size and long ones shrink", () => {
  const getSizes = (name: keyof typeof TABLE_INPUTS) => {
    const markup = draw({ input: TABLE_INPUTS[name], frame: 128 });
    const table = getGroupMarkup({ markup, mark: "data-output-cells" })!;
    return [
      ...new Set(
        [...table.matchAll(/<text[^>]*font-size="([^"]*)"/g)].map(
          ([, size]) => {
            return Number(size);
          },
        ),
      ),
    ];
  };
  assert.deepEqual(getSizes("default"), [20]);
  assert.deepEqual(getSizes("dense"), [12]);
});
