import assert from "node:assert/strict";
import test from "node:test";
import { DATA_PIPELINE_DEFAULT_INPUT } from "../../../presets/DataPipeline/DataPipeline.fixtures";
import { readPipeline } from "./pipelineDrawing";
import { THEME_ROWS } from "./stockDrawing";

test("the canvas is bare until the heading, and every card stands by f43", () => {
  THEME_ROWS.forEach((extreme) => {
    const early = readPipeline(11.75, DATA_PIPELINE_DEFAULT_INPUT, extreme);
    early.all("text, [data-pipeline-connector], rect").forEach((part) => {
      if (part.getAttribute("width") !== "960") {
        assert.equal(early.opacity(part), 0, `${extreme.name}: f11.75`);
      }
    });
    const ready = readPipeline(43, DATA_PIPELINE_DEFAULT_INPUT, extreme);
    const settled = readPipeline(43.75, DATA_PIPELINE_DEFAULT_INPUT, extreme);
    assert.doesNotMatch(ready.markup, /NaN|Infinity/u, extreme.name);
    assert.equal(ready.markup, settled.markup, `${extreme.name}: entrances`);
    assert.equal(ready.opacity(ready.all("text").at(-1)!), 1, extreme.name);
    ready.all("[data-pipeline-stage] text").forEach((label) => {
      assert.equal(ready.opacity(label), 1, `${extreme.name}: card`);
    });
  });
});

test("the marker never turns back or passes the next card under any theme", () => {
  THEME_ROWS.forEach((extreme) => {
    [59, 101].forEach((departure) => {
      const steps = [0, 0.5, 1, 2, 3, 4, 4.5, 4.75, 5];
      const xs = steps.map((step) => {
        const frame = departure + step;
        const drawing = readPipeline(
          frame,
          DATA_PIPELINE_DEFAULT_INPUT,
          extreme,
        );
        const dot = drawing.all("[data-pipeline-marker] circle").at(-1);
        assert.ok(dot, `${extreme.name}: marker at f${frame}`);
        assert.equal(drawing.opacity(dot), 1, `${extreme.name} f${frame}`);
        return Number(dot.getAttribute("cx"));
      });
      xs.slice(1).forEach((x, index) => {
        assert.ok(x >= xs[index], `${extreme.name}: back at step ${index}`);
      });
      assert.ok(xs.at(-1)! > xs.at(-2)!, `${extreme.name}: lands on contact`);
    });
  });
});

test("the picture stands still from f128 to the loop fade", () => {
  THEME_ROWS.forEach((extreme) => {
    const hold = readPipeline(128, DATA_PIPELINE_DEFAULT_INPUT, extreme).markup;
    [139.5, 149].forEach((frame) => {
      assert.equal(
        readPipeline(frame, DATA_PIPELINE_DEFAULT_INPUT, extreme).markup,
        hold,
        `${extreme.name}: still at f${frame}`,
      );
    });
  });
});

test("nothing but the last card is painted where films cut it out", () => {
  THEME_ROWS.filter(({ name }) => {
    // Hand-drawn lines wander, and the heaviest cut through the card itself.
    return !/rough|wildest|heav/u.test(name);
  }).forEach((extreme) => {
    [139.5, 150, 160].forEach((frame) => {
      const drawing = readPipeline(frame, DATA_PIPELINE_DEFAULT_INPUT, extreme);
      const parts = drawing
        .all("[data-pipeline-connector], [data-pipeline-meter]")
        .map((part) => {
          return drawing.ink(part)!;
        });
      assert.equal(parts.length, 4);
      parts.forEach((ink) => {
        const isInside = ink.right > 723 && ink.top < 412 && ink.bottom > 205;
        assert.equal(isInside, false, `${extreme.name}: ${ink.right}`);
      });
    });
  });
  const card = readPipeline(150).all('[data-pipeline-stage="3"] rect')[0];
  assert.deepEqual(
    ["x", "y", "width", "height"].map((name) => {
      return card.getAttribute(name);
    }),
    ["724", "206", "172", "205"],
  );
});

test("a marker stays larger than the line it travels under any theme", () => {
  THEME_ROWS.forEach((extreme) => {
    const drawing = readPipeline(61, DATA_PIPELINE_DEFAULT_INPUT, extreme);
    const [line] = drawing.all('[data-pipeline-connector="0"] path');
    const dot = drawing.all("[data-pipeline-marker] circle").at(-1)!;
    const width = Number(line.getAttribute("stroke-width"));
    assert.ok(2 * Number(dot.getAttribute("r")) > width, extreme.name);
  });
});
