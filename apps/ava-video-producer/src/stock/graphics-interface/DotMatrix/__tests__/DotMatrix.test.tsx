import assert from "node:assert/strict";
import test from "node:test";
import {
  makeStockElement,
  type StockDrawing,
} from "../../../graphics-data/DataPipeline/__tests__/stockDrawing";
import { mountInDom } from "../../../graphics-data/SourceMerge/__tests__/mountInDom";
import {
  DOT_MATRIX_DEFAULT_INPUT,
  dotMatrixDenseInput,
} from "../../../presets/DotMatrix/DotMatrix.fixtures";
import {
  COHORTS,
  getFilledDots,
  getPaintedCount,
  getVisibleTexts,
  readCohort,
} from "./cohortDrawing";

function _getLegend(drawing: Readonly<StockDrawing>): string[] {
  return getVisibleTexts(drawing).filter((text) => {
    return /^\d+ [a-z]/u.test(text);
  });
}

test("the cohort and its total stand before anything is counted", () => {
  COHORTS.forEach(([name, input]) => {
    const total = input.groups.reduce((sum, { value }) => {
      return sum + value;
    }, 0);
    [28, 33.75].forEach((frame) => {
      const drawing = readCohort({ frame, input });
      const dots = drawing.all("[data-cohort-dot]");
      assert.equal(dots.length, total, name);
      assert.equal(drawing.opacity(dots[0]), 1, name);
      assert.ok(getVisibleTexts(drawing).includes(`of ${total}`), name);
      assert.deepEqual(getFilledDots(drawing), [], name);
      assert.equal(getPaintedCount(drawing), undefined, name);
      assert.deepEqual(_getLegend(drawing), [], name);
    });
  });
});

test("the number is always the number of filled dots", () => {
  COHORTS.forEach(([name, input, selected]) => {
    const frames = [
      34, 34.25, 35, 38, 44.5, 50, 58, 63.75, 70, 79, 88, 92, 93, 93.75, 94,
      120, 150,
    ];
    const counts = frames.map((frame) => {
      const drawing = readCohort({ frame, input });
      const count = getPaintedCount(drawing);
      assert.equal(count, getFilledDots(drawing).length, `${name} f${frame}`);
      return count!;
    });
    counts.slice(1).forEach((count, index) => {
      assert.ok(count >= counts[index], `${name}: never counts back`);
    });
    assert.equal(counts[0], Math.min(1, selected), name);
    assert.deepEqual(counts.slice(-3), [selected, selected, selected], name);
  });
});

test("the legend waits for the final count and names every group", () => {
  const getLegendAt = (frame: number) => {
    return _getLegend(readCohort({ frame, input: dotMatrixDenseInput }));
  };
  assert.deepEqual(getLegendAt(93.75), []);
  assert.deepEqual(getLegendAt(94), [
    "25 selected",
    "25 remaining",
    "25 reviewed",
    "25 queued",
  ]);
  const hidden = { ...DOT_MATRIX_DEFAULT_INPUT, showLegend: false };
  [94, 150].forEach((frame) => {
    const drawing = readCohort({ frame, input: hidden });
    assert.deepEqual(_getLegend(drawing), []);
    assert.equal(drawing.all('circle[cy="492"]').length, 0);
  });
});

test("reordered groups fill the same dots and keep their legend order", () => {
  const groups = [
    { label: "alpha", value: 12, selected: false },
    { label: "beta", value: 20, selected: true },
    { label: "gamma", value: 31, selected: false },
    { label: "delta", value: 17, selected: true },
  ];
  const input = { ...DOT_MATRIX_DEFAULT_INPUT, groups };
  const reordered = { ...input, groups: [...groups].reverse() };
  [50, 70, 93, 150].forEach((frame) => {
    const filled = getFilledDots(readCohort({ frame, input }));
    assert.ok(filled.length > 0);
    assert.deepEqual(
      getFilledDots(readCohort({ frame, input: reordered })),
      filled,
    );
  });
  assert.deepEqual(_getLegend(readCohort({ frame: 150, input: reordered })), [
    "17 delta",
    "31 gamma",
    "20 beta",
    "12 alpha",
  ]);
});

test("a ring is hollow, opens on the dot that just filled and clears", () => {
  const getRings = (frame: number) => {
    return readCohort({ frame }).all("[data-cohort-ring]");
  };
  assert.equal(getRings(33.75).length, 0);
  const rings = [34, 50, 70, 93].flatMap(getRings);
  assert.ok(rings.length >= 4);
  rings.forEach((ring) => {
    const shapes = Array.from(ring.children);
    assert.ok(shapes.length > 0);
    shapes.forEach((shape) => {
      assert.equal(shape.getAttribute("fill"), "none");
    });
    const dot = ring.parentElement!;
    assert.equal(dot.getAttribute("data-cohort-dot"), "filled");
  });
  assert.equal(getRings(101).length, 0);
  const none = COHORTS.find(([name]) => {
    return name === "none of 40";
  })!;
  [34, 60, 94].forEach((frame) => {
    const still = readCohort({ frame, input: none[1] });
    assert.equal(still.all("[data-cohort-ring]").length, 0);
    assert.equal(getPaintedCount(still), 0);
  });
});

test("seeking one mounted cohort draws what a fresh one draws", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 14, 33, 34, 50, 70, 94, 98, 150, 179];
  const shuffled = [98, 14, 150, 34, 0, 94, 179, 50, 33, 70];
  for (const frame of [...frames, ...[...frames].reverse(), ...shuffled]) {
    const element = makeStockElement({
      request: { preset: "dot-matrix" },
      frame,
    });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }
});
