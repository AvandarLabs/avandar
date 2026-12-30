import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  getCutPaint,
  getLetters,
  getMeetingTexts,
  makeTrackedExtremes,
} from "../../../graphics-data/DataPipeline/__tests__/stockBounds";
import { THEME_ROWS } from "../../../graphics-data/DataPipeline/__tests__/stockDrawing";
import { MATRIX_INPUTS, readMatrix, REORDERED_INPUT } from "./matrixDrawing";

/** The lowest line of the picture a film shows. */
const FILM_BOTTOM = 557;

test("the whole key stands above the line films cut at", () => {
  THEME_ROWS.forEach((extreme) => {
    MATRIX_INPUTS.forEach(([name, input]) => {
      const drawing = readMatrix({ frame: 150, input, extreme });
      const label = `${extreme.name}: ${name}`;
      const marks = drawing.all("[data-capability-key] [data-state-glyph]");
      assert.equal(marks.length, 4);
      marks.forEach((mark) => {
        const { top, bottom } = drawing.ink(mark)!;
        assert.ok(bottom < FILM_BOTTOM, `${label}: ${bottom}`);
        assert.ok(top > 176 + 5 * 66, `${label}: ${top}`);
      });
      getLetters(drawing).forEach((letters) => {
        assert.ok(letters.bottom < FILM_BOTTOM, `${label}: ${letters.label}`);
      });
    });
  });
});

test("every mark stays in its cell, clear of its note", () => {
  THEME_ROWS.forEach((extreme) => {
    MATRIX_INPUTS.forEach(([name, input]) => {
      const drawing = readMatrix({ frame: 150, input, extreme });
      const label = `${extreme.name}: ${name}`;
      assert.deepEqual(getCutPaint(drawing), [], label);
      const width = 606 / input.options.length;
      drawing.all("[data-cell]").forEach((cell) => {
        const [rowId, optionId] = cell.getAttribute("data-cell")!.split(":");
        const row = input.capabilities.findIndex(({ id }) => {
          return id === rowId;
        });
        const column = input.options.findIndex(({ id }) => {
          return id === optionId;
        });
        const glyph = cell.querySelector("[data-state-glyph]")!;
        const ink = drawing.ink(glyph)!;
        assert.ok(ink.left > 302 + column * width + 3, label);
        assert.ok(ink.top > 176 + row * 66 + 3, `${label}: ${ink.top}`);
        assert.ok(ink.bottom < 176 + (row + 1) * 66 - 3, label);
        const note = cell.querySelector("text");
        const x = Number(
          note?.getAttribute("x") ??
            note?.querySelector("tspan")?.getAttribute("x") ??
            302 + (column + 1) * width,
        );
        assert.ok(x - ink.right > 6, `${label}: ${x - ink.right}`);
      });
    });
  });
});

test("the lines of the table follow the theme's lines", () => {
  const getWidths = (name: string) => {
    const extreme = THEME_ROWS.find(propEq("name", name))!;
    const drawing = readMatrix({ frame: 150, extreme });
    return new Set(
      drawing.all("line").map((line) => {
        return Number(line.getAttribute("stroke-width"));
      }),
    );
  };
  assert.deepEqual([...getWidths("classic")], [1]);
  assert.deepEqual([...getWidths("heavy-lines")], [3]);
});

test("texts never meet, however loose their letters are", () => {
  makeTrackedExtremes([]).forEach((extreme) => {
    MATRIX_INPUTS.forEach(([name, input]) => {
      const drawing = readMatrix({ frame: 150, input, extreme });
      const label = `${extreme.name}: ${name}`;
      assert.deepEqual(getMeetingTexts(drawing), [], label);
      assert.deepEqual(getCutPaint(drawing), [], label);
    });
  });
});

test("every part is plainly seen on its cue under any theme", () => {
  THEME_ROWS.forEach((extreme) => {
    const getOpacity = ({
      frame,
      selector,
    }: Readonly<{ frame: number; selector: string }>) => {
      const drawing = readMatrix({ frame, input: REORDERED_INPUT, extreme });
      return drawing.opacity(drawing.all(selector)[0]);
    };
    [
      { cue: 12, selector: "text" },
      { cue: 18, selector: "[aria-label='Site north']" },
      { cue: 20, selector: "[data-capability-key]" },
      { cue: 36, selector: '[data-capability="row-0"]' },
      { cue: 50, selector: '[data-capability="row-1"]' },
      { cue: 92, selector: '[data-capability="row-4"]' },
      { cue: 106, selector: "[data-focus]" },
    ].forEach(({ cue, selector }) => {
      const label = `${extreme.name}: ${selector}`;
      assert.equal(getOpacity({ frame: cue - 0.25, selector }), 0, label);
      const opacity = getOpacity({ frame: cue, selector });
      assert.ok(opacity >= 0.3, `${label}: ${opacity}`);
    });
  });
});
