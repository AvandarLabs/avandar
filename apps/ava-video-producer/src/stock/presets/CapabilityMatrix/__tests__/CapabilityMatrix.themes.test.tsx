import assert from "node:assert/strict";
import test from "node:test";
import { THEME_ROWS } from "../../../graphics-data/DataPipeline/__tests__/stockDrawing";
import {
  getRowOpacities,
  MATRIX_INPUTS,
  readMatrix,
  REORDERED_INPUT,
} from "./matrixDrawing";

/** The picture without the loop fade around it, which a theme may slow down. */
function _getPicture(options: Parameters<typeof readMatrix>[0]): string {
  const [picture] = readMatrix(options).all("svg > g > g");
  return picture.outerHTML;
}

test("the table and its key stand before the first state under any theme", () => {
  THEME_ROWS.forEach((extreme) => {
    const early = readMatrix({ frame: 11.75, extreme });
    early.all("text, path, rect").forEach((part) => {
      if (part.getAttribute("width") !== "960") {
        assert.equal(early.opacity(part), 0, `${extreme.name}: f11.75`);
      }
    });
    const ready = readMatrix({ frame: 35, extreme });
    assert.doesNotMatch(ready.markup, /NaN|Infinity/u, extreme.name);
    const [key] = ready.all("[data-capability-key]");
    assert.equal(ready.opacity(key), 1, extreme.name);
    assert.deepEqual(getRowOpacities(ready), [0, 0, 0], extreme.name);
    assert.equal(
      _getPicture({ frame: 35, extreme }),
      _getPicture({ frame: 35.75, extreme }),
      `${extreme.name}: setup`,
    );
    assert.equal(
      _getPicture({ frame: 128, extreme }),
      _getPicture({ frame: 150, extreme }),
      `${extreme.name}: hold`,
    );
  });
});

test("every row is complete before the next under any theme", () => {
  THEME_ROWS.forEach((extreme) => {
    [50, 64, 78, 92, 106].forEach((nextCue, index) => {
      const drawing = readMatrix({
        frame: nextCue - 0.25,
        input: REORDERED_INPUT,
        extreme,
      });
      const opacities = getRowOpacities(drawing);
      assert.equal(opacities[index], 1, `${extreme.name}: row ${index}`);
      assert.equal(opacities[index + 1] ?? 0, 0, extreme.name);
    });
  });
});

test("the tick stays eight units clear of the table under any theme", () => {
  THEME_ROWS.forEach((extreme) => {
    [36, 45, 58, 62, 90, 105].forEach((frame) => {
      const drawing = readMatrix({ frame, extreme });
      const tick = drawing.ink(drawing.all("[data-capability-tick]")[0])!;
      assert.ok(tick.right <= 46, `${extreme.name}: ${tick.right}`);
      assert.ok(tick.bottom - tick.top <= 9, extreme.name);
    });
  });
});

test("marks clear their notes, and the key ends above a film's cut", () => {
  THEME_ROWS.filter(({ name }) => {
    // Hand-drawn marks wander as far as the theme says.
    return !/rough|wildest|sketch/u.test(name);
  }).forEach((extreme) => {
    MATRIX_INPUTS.forEach(([name, input]) => {
      const drawing = readMatrix({ frame: 150, input, extreme });
      drawing.all("[data-cell] [data-state-glyph]").forEach((glyph) => {
        const note = glyph.parentElement!.querySelector("text");
        const x = Number(
          note?.getAttribute("x") ??
            note?.querySelector("tspan")?.getAttribute("x") ??
            Infinity,
        );
        const { right } = drawing.ink(glyph)!;
        assert.ok(x - right > 6, `${extreme.name} ${name}: ${x - right}`);
      });
      drawing
        .all("[data-capability-key] [data-state-glyph]")
        .forEach((glyph) => {
          const { top, bottom } = drawing.ink(glyph)!;
          assert.ok(bottom < 557, `${extreme.name}: ${bottom}`);
          assert.ok(top > 176 + 5 * 66, `${extreme.name}: ${top}`);
        });
    });
  });
});

test("a column's frame leaves its heading and the caption free", () => {
  THEME_ROWS.filter(({ name }) => {
    return !/rough|wildest|sketch/u.test(name);
  }).forEach((extreme) => {
    const drawing = readMatrix({
      frame: 150,
      input: REORDERED_INPUT,
      extreme,
    });
    const box = drawing.all("[data-focus]")[0];
    const stroke = Number(box.getAttribute("stroke-width"));
    const innerTop = Number(box.getAttribute("y")) + stroke / 2;
    // A heading of 18 units stands on y108 with capitals of about 13.
    assert.ok(95 - innerTop >= 3, `${extreme.name}: ${innerTop}`);
    assert.ok(innerTop - stroke > 80, `${extreme.name}: caption`);
  });
});
