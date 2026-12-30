/** Measured run geometry, tracking, figures, tabs, bounds, and caching. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { prop } from "@avandar/utils";
import metric from "../data/figtreeStudio/400.json";
import { getCachedTextCalculation } from "../getCachedTextCalculation";
import { getTextBoundsFromRun } from "../getTextBoundsFromRun";
import { getTextRunFromText } from "../getTextRunFromText";
import { TEXT_METRICS_LIMITS } from "../textMetrics.constants";
import type { FontMetricRecord } from "../FontMetricRecord.types";
import type { Result, TextRun, TextStyle } from "../textMetrics.types";

const TEST_FONT: FontMetricRecord = {
  ...metric,
  role: "primary",
  style: "normal",
  verticalMetricSource: "hhea",
  unitsPerEm: 1000,
  ascender: 750,
  descender: 250,
  numericVariants: {
    normal: { glyphs: { "49": { glyphId: 2, advance: 300, bounds: null } } },
    tabular: {
      mode: "tnum",
      glyphs: { "49": { glyphId: 3, advance: 600, bounds: null } },
    },
  },
  glyphs: {
    "65": {
      glyphId: 1,
      advance: 600,
      bounds: { xMin: -100, yMin: -200, xMax: 650, yMax: 700 },
    },
    "32": { glyphId: 4, advance: 250, bounds: null },
    "233": { glyphId: 5, advance: 500, bounds: null },
  },
};

const BASE_STYLE: TextStyle = {
  profile: "generic",
  font: TEST_FONT,
  fontSize: 20,
  lineHeight: 24,
  tracking: 2,
  figures: "normal",
};

function _getValue(result: Result<TextRun>): TextRun {
  assert.equal(result.ok, true, JSON.stringify(result));
  if (!result.ok) {
    throw new Error("Expected a valid run");
  }
  return result.value;
}

test("AA advances 26 pixels with tracking only between graphemes", () => {
  const run = _getValue(getTextRunFromText({ text: "AA", style: BASE_STYLE }));
  assert.equal(run.advance, 26);
  assert.deepEqual(run.graphemes.map(prop("x")), [0, 14]);
});

test("ink overhang stays signed and anchor translation uses advance", () => {
  const run = _getValue(getTextRunFromText({ text: "AA", style: BASE_STYLE }));
  assert.deepEqual(
    getTextBoundsFromRun({ run, anchor: "start", baseline: 17 }),
    {
      xMin: -2,
      xMax: 27,
      yMin: 3,
      yMax: 21,
      width: 29,
      height: 18,
    },
  );
  assert.equal(
    getTextBoundsFromRun({ run, anchor: "middle", baseline: 0 }).xMin,
    -15,
  );
  assert.equal(
    getTextBoundsFromRun({ run, anchor: "end", baseline: 0 }).xMax,
    1,
  );
});

test("NFC glyphs retain the decomposed source UTF16 range", () => {
  const run = _getValue(
    getTextRunFromText({ text: "e\u0301A", style: BASE_STYLE }),
  );
  assert.equal(run.text, "éA");
  assert.equal(run.advance, 24);
  assert.deepEqual(
    run.graphemes.map(({ start, end }) => {
      return [start, end];
    }),
    [
      [0, 2],
      [2, 3],
    ],
  );
});

test("negative tracking moves the second grapheme without trailing spacing", () => {
  assert.equal(
    _getValue(
      getTextRunFromText({
        text: "AA",
        style: { ...BASE_STYLE, tracking: -3 },
      }),
    ).advance,
    21,
  );
});

test("normal and tabular digits use their emitted glyph mappings", () => {
  assert.equal(
    _getValue(getTextRunFromText({ text: "11", style: BASE_STYLE })).advance,
    14,
  );
  const run = _getValue(
    getTextRunFromText({
      text: "11",
      style: { ...BASE_STYLE, figures: "tabular" },
    }),
  );
  assert.equal(run.advance, 26);
  assert.equal(run.graphemes[0].glyphId, 3);
});

test("empty runs have zero bounds while spaces preserve their advance", () => {
  const empty = _getValue(getTextRunFromText({ text: "", style: BASE_STYLE }));
  assert.equal(empty.advance, 0);
  assert.equal(empty.inkBounds, undefined);
  assert.deepEqual(
    getTextBoundsFromRun({ run: empty, anchor: "end", baseline: 17 }),
    {
      xMin: 0,
      xMax: 0,
      yMin: 0,
      yMax: 0,
      width: 0,
      height: 0,
    },
  );
  const spaces = _getValue(
    getTextRunFromText({ text: "  ", style: BASE_STYLE }),
  );
  assert.equal(spaces.advance, 12);
  assert.equal(spaces.inkBounds, undefined);
});

test("conservative bounds round edges outward once to a sixty fourth pixel", () => {
  const run = _getValue(
    getTextRunFromText({
      text: "A",
      style: { ...BASE_STYLE, fontSize: 13.13 },
    }),
  );
  assert.ok(Math.abs(run.graphemes[0].advance - 7.878) < 1e-12);
  assert.equal(run.bounds.xMin, -1.328125);
  assert.equal(run.bounds.xMax, 8.546875);
});

test("literal tabs advance to four-space stops including tracking", () => {
  const run = _getValue(
    getTextRunFromText({
      text: "A\tA",
      style: { ...BASE_STYLE, tracking: 0 },
    }),
  );
  assert.deepEqual(
    run.graphemes.map(({ x, advance }) => {
      return [x, advance];
    }),
    [
      [0, 12],
      [12, 8],
      [20, 12],
    ],
  );
  assert.equal(run.graphemes[1].glyphId, undefined);
  assert.equal(run.graphemes[1].inkBounds, undefined);
});

test("tracked tabs put the following glyph exactly on a four-space stop", () => {
  const run = _getValue(
    getTextRunFromText({ text: "A\tA", style: BASE_STYLE }),
  );
  assert.equal(run.graphemes[2].x, 28);
  assert.equal(run.advance, 40);
});

test("runs retain the normalized figure mode used to select glyphs", () => {
  const defaultRun = _getValue(
    getTextRunFromText({
      text: "11",
      style: { ...BASE_STYLE, figures: undefined },
    }),
  );
  const normalRun = _getValue(
    getTextRunFromText({ text: "11", style: BASE_STYLE }),
  );
  const tabularRun = _getValue(
    getTextRunFromText({
      text: "11",
      style: { ...BASE_STYLE, figures: "tabular" },
    }),
  );
  assert.equal(defaultRun.figures, "normal");
  assert.equal(normalRun.figures, "normal");
  assert.equal(tabularRun.figures, "tabular");
});

test("tabular substitutions apply to punctuation, operators and spaces with signed tracking", () => {
  const punctuationFont: FontMetricRecord = {
    ...TEST_FONT,
    glyphs: {
      ...TEST_FONT.glyphs,
      "44": { glyphId: 8, advance: 600, bounds: null },
      "43": { glyphId: 9, advance: 600, bounds: null },
      "61": { glyphId: 10, advance: 600, bounds: null },
    },
    numericVariants: {
      ...TEST_FONT.numericVariants,
      tabular: {
        ...TEST_FONT.numericVariants.tabular,
        glyphs: {
          ...TEST_FONT.numericVariants.tabular.glyphs,
          "44": { glyphId: 11, advance: 400, bounds: null },
          "32": { glyphId: 12, advance: 400, bounds: null },
          "43": { glyphId: 13, advance: 800, bounds: null },
          "61": { glyphId: 14, advance: 800, bounds: null },
        },
      },
    },
  };
  [-1.25, 2.5].forEach((tracking) => {
    const run = _getValue(
      getTextRunFromText({
        text: ", +=A",
        style: {
          ...BASE_STYLE,
          font: punctuationFont,
          tracking,
          figures: "tabular",
        },
      }),
    );
    assert.equal(run.advance, 60 + 4 * tracking);
    assert.deepEqual(run.graphemes.map(prop("advance")), [8, 8, 16, 16, 12]);
    assert.deepEqual(run.graphemes.map(prop("glyphId")), [11, 12, 13, 14, 1]);
  });
});

test("cached results cannot be poisoned by a caller changing returned geometry", () => {
  const first = _getValue(
    getTextRunFromText({ text: "AA", style: BASE_STYLE }),
  );
  assert.throws(() => {
    first.graphemes[0].advance = 900;
  }, TypeError);
  assert.equal(
    _getValue(getTextRunFromText({ text: "AA", style: BASE_STYLE }))
      .graphemes[0].advance,
    12,
  );
  assert.equal(
    _getValue(
      getTextRunFromText({
        text: "AA",
        style: { ...BASE_STYLE, tracking: 3 },
      }),
    ).advance,
    27,
  );
});

test("changed asset metric identity and glyph geometry cannot reuse cached runs", () => {
  getTextRunFromText({ text: "A", style: BASE_STYLE });
  const updated = _getValue(
    getTextRunFromText({
      text: "A",
      style: {
        ...BASE_STYLE,
        metricsSha256: "new-metrics",
        font: {
          ...TEST_FONT,
          assetSha256: "new-asset",
          glyphs: {
            ...TEST_FONT.glyphs,
            "65": { ...TEST_FONT.glyphs[65], advance: 700 },
          },
        },
      },
    }),
  );
  assert.equal(updated.advance, 14);
  assert.equal(updated.source.assetSha256, "new-asset");
  assert.equal(updated.source.metricsSha256, "new-metrics");
});

test("bounded calculation caches evict the oldest input while retaining recent results", () => {
  Array.from({ length: TEXT_METRICS_LIMITS.cacheEntries + 1 }, (_, index) => {
    return getCachedTextCalculation({
      namespace: "eviction-test",
      input: index,
      calculate: () => {
        return { ok: true, value: index };
      },
    });
  });
  assert.deepEqual(
    getCachedTextCalculation({
      namespace: "eviction-test",
      input: 0,
      calculate: () => {
        return { ok: true, value: 999 };
      },
    }),
    { ok: true, value: 999 },
  );
  assert.deepEqual(
    getCachedTextCalculation({
      namespace: "eviction-test",
      input: TEXT_METRICS_LIMITS.cacheEntries,
      calculate: () => {
        return { ok: true, value: 999 };
      },
    }),
    { ok: true, value: TEXT_METRICS_LIMITS.cacheEntries },
  );
});

test("caches repeated text and style by font record identity", () => {
  const font = { ...metric };
  const otherFont = { ...metric };
  let calculations = 0;
  const calculate = (record: typeof font) => {
    return getCachedTextCalculation({
      namespace: "font-record-identity-test",
      input: { text: "example", style: { font: record, fontSize: 20 } },
      calculate: () => {
        return { ok: true, value: ++calculations };
      },
    });
  };
  assert.deepEqual(calculate(font), { ok: true, value: 1 });
  assert.deepEqual(calculate(font), { ok: true, value: 1 });
  assert.deepEqual(calculate(otherFont), { ok: true, value: 2 });
});
