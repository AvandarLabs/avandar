import assert from "node:assert/strict";
import { test } from "node:test";
import manifest from "../../../scripts/fonts/manifest.json";
import controlSymbols from "../data/controlSymbols/400.json";
import metric from "../data/figtreeStudio/400.json";
import symbols from "../data/symbols/400.json";
import { getCachedTextCalculation } from "../getCachedTextCalculation";
import { getTextBoundsFromRun } from "../getTextBoundsFromRun";
import { getTextRunFromText } from "../getTextRunFromText";
import { TEXT_METRICS_LIMITS } from "../textMetrics.constants";
import type { FontMetricRecord } from "../FontMetricRecord.types";
import type { Result, TextRun, TextStyle } from "../textMetrics.types";

const font: FontMetricRecord = {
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
const style: TextStyle = {
  profile: "generic",
  font,
  fontSize: 20,
  lineHeight: 24,
  tracking: 2,
  figures: "normal",
};
function getValue(result: Result<TextRun>): TextRun {
  assert.equal(result.ok, true, JSON.stringify(result));
  if (!result.ok) {
    throw new Error("Expected a valid run");
  }
  return result.value;
}

test("AA advances 26 pixels with tracking only between graphemes", () => {
  const run = getValue(getTextRunFromText({ text: "AA", style }));
  assert.equal(run.advance, 26);
  assert.deepEqual(
    run.graphemes.map(({ x }) => {
      return x;
    }),
    [0, 14],
  );
});

test("ink overhang stays signed and anchor translation uses advance", () => {
  const run = getValue(getTextRunFromText({ text: "AA", style }));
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
  const run = getValue(getTextRunFromText({ text: "e\u0301A", style }));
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
    getValue(
      getTextRunFromText({ text: "AA", style: { ...style, tracking: -3 } }),
    ).advance,
    21,
  );
});

test("normal and tabular digits use their emitted glyph mappings", () => {
  assert.equal(getValue(getTextRunFromText({ text: "11", style })).advance, 14);
  const run = getValue(
    getTextRunFromText({ text: "11", style: { ...style, figures: "tabular" } }),
  );
  assert.equal(run.advance, 26);
  assert.equal(run.graphemes[0].glyphId, 3);
});

test("empty runs have zero bounds while spaces preserve their advance", () => {
  const empty = getValue(getTextRunFromText({ text: "", style }));
  assert.equal(empty.advance, 0);
  assert.equal(empty.inkBounds, null);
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
  const spaces = getValue(getTextRunFromText({ text: "  ", style }));
  assert.equal(spaces.advance, 12);
  assert.equal(spaces.inkBounds, null);
});

test("conservative bounds round edges outward once to a sixty fourth pixel", () => {
  const run = getValue(
    getTextRunFromText({ text: "A", style: { ...style, fontSize: 13.13 } }),
  );
  assert.ok(Math.abs(run.graphemes[0].advance - 7.878) < 1e-12);
  assert.equal(run.bounds.xMin, -1.328125);
  assert.equal(run.bounds.xMax, 8.546875);
});

test("unresolved marks complex scripts emoji and bidi controls return source diagnostics", () => {
  ["A\u0301\u0301", "א", "क", "👩‍💻", "A\u202e"].forEach((text) => {
    const result = getTextRunFromText({ text, style });
    assert.equal(result.ok, false, text);
    if (!result.ok) {
      assert.equal(result.issues[0].reason, "unsupported-sequence");
      assert.equal(result.issues[0].fontId, font.fontId);
      assert.equal(typeof result.issues[0].start, "number");
    }
  });
});

test("missing glyphs report original ranges rather than estimated geometry", () => {
  const result = getTextRunFromText({ text: "e\u0301Z", style });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issues[0].reason, "missing-glyph");
    assert.equal(result.issues[0].codepoint, 90);
    assert.deepEqual([result.issues[0].start, result.issues[0].end], [2, 3]);
  }
});

test("pinned fallback uses its actual weight vertical metrics and source identity", () => {
  const fallback: FontMetricRecord = {
    ...font,
    role: "symbolFallback",
    fontId: "symbols",
    instanceId: "symbols-400",
    weight: 400,
    ascender: 900,
    descender: 300,
    glyphs: {
      "8594": {
        glyphId: 7,
        advance: 800,
        bounds: { xMin: 0, xMax: 800, yMin: -100, yMax: 500 },
      },
    },
  };
  const fallbackStyle: TextStyle = {
    ...style,
    font: { ...font, weight: 700 },
    fallbacks: [
      {
        font: fallback,
        binding: {
          fontId: font.fontId,
          instanceId: font.instanceId,
          codepoint: 8594,
          fallbackFontId: "symbols",
          fallbackInstanceId: "symbols-400",
          fallbackWeight: 400,
          assetSha256: fallback.assetSha256,
          metricsSha256: "pinned-metrics",
          assetPath: "fonts/symbols/400.woff2",
          metricsPath: "src/textMetrics/data/symbols/400.json",
        },
      },
    ],
  };
  const run = getValue(
    getTextRunFromText({ text: "A→", style: fallbackStyle }),
  );
  assert.equal(run.advance, 30);
  assert.equal(run.ascender, 18);
  assert.equal(run.descender, 6);
  assert.equal(run.graphemes[1].source.fontId, "symbols");
  assert.equal(run.graphemes[1].source.weight, 400);
  assert.equal(run.graphemes[1].source.metricsSha256, "pinned-metrics");
  const bad = getTextRunFromText({
    text: "→",
    style: {
      ...fallbackStyle,
      fallbacks: [
        {
          ...fallbackStyle.fallbacks![0],
          binding: {
            ...fallbackStyle.fallbacks![0].binding,
            fallbackWeight: 700,
          },
        },
      ],
    },
  });
  assert.equal(bad.ok, false);
});

test("nonfinite style values and enabled shaping fail before measurement", () => {
  [
    { fontSize: NaN },
    { fontSize: 0 },
    { lineHeight: 0 },
    { tracking: Infinity },
    { features: { kerning: true } },
  ].forEach((change) => {
    assert.equal(
      getTextRunFromText({ text: "A", style: { ...style, ...change } }).ok,
      false,
    );
  });
});

test("literal tabs advance to four-space stops including tracking", () => {
  const run = getValue(
    getTextRunFromText({ text: "A\tA", style: { ...style, tracking: 0 } }),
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
});

test("cached results cannot be poisoned by a caller changing returned geometry", () => {
  const first = getValue(getTextRunFromText({ text: "AA", style }));
  first.graphemes[0].advance = 900;
  assert.equal(
    getValue(getTextRunFromText({ text: "AA", style })).graphemes[0].advance,
    12,
  );
  assert.equal(
    getValue(
      getTextRunFromText({ text: "AA", style: { ...style, tracking: 3 } }),
    ).advance,
    27,
  );
});

test("unadmitted tabular features and malformed vertical metrics are rejected", () => {
  [
    {
      ...style,
      figures: "tabular" as const,
      font: { ...font, features: { ...font.features, tabular: false } },
    },
    { ...style, font: { ...font, ascender: NaN } },
    { ...style, font: { ...font, descender: -1 } },
    {
      ...style,
      font: { ...font, features: { ...font.features, kerning: true } },
    },
  ].forEach((invalidStyle) => {
    assert.equal(
      getTextRunFromText({ text: "", style: invalidStyle }).ok,
      false,
    );
  });
});

test("work limits return failures instead of partially measured long text", () => {
  ["A".repeat(8193), "A".repeat(32769)].forEach((text) => {
    const result = getTextRunFromText({ text, style });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.issues[0].reason, "limit-exceeded");
    }
  });
});

test("changed asset metric identity and glyph geometry cannot reuse cached runs", () => {
  getTextRunFromText({ text: "A", style });
  const updated = getValue(
    getTextRunFromText({
      text: "A",
      style: {
        ...style,
        metricsSha256: "new-metrics",
        font: {
          ...font,
          assetSha256: "new-asset",
          glyphs: {
            ...font.glyphs,
            "65": { ...font.glyphs[65], advance: 700 },
          },
        },
      },
    }),
  );
  assert.equal(updated.advance, 14);
  assert.equal(updated.source.assetSha256, "new-asset");
  assert.equal(updated.source.metricsSha256, "new-metrics");
});

test("tracked tabs put the following glyph exactly on a four-space stop", () => {
  const run = getValue(getTextRunFromText({ text: "A\tA", style }));
  assert.equal(run.graphemes[2].x, 28);
  assert.equal(run.advance, 40);
});

test("every admitted primary character including Latin1 symbols is measurable", () => {
  const admittedFont: FontMetricRecord = {
    ...font,
    glyphs: metric.glyphs,
    numericVariants: {
      ...font.numericVariants,
      normal: metric.numericVariants.normal,
    },
  };
  Object.keys(metric.glyphs).forEach((key) => {
    const text = String.fromCodePoint(Number(key));
    const result = getTextRunFromText({
      text,
      style: { ...style, font: admittedFont },
    });
    assert.equal(result.ok, true, `${key}: ${text}: ${JSON.stringify(result)}`);
  });
});

test("unknown metric schema or algorithm versions fail before an empty run", () => {
  [{ schemaVersion: 2 }, { algorithmVersion: "unknown" }].forEach((version) => {
    const result = getTextRunFromText({
      text: "",
      style: { ...style, font: { ...font, ...version } },
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.issues[0].reason, "unsupported-instance");
    }
  });
});

function getAdmittedFont(
  record: typeof metric | typeof symbols | typeof controlSymbols,
): FontMetricRecord {
  return {
    ...record,
    role: record.role === "primary" ? "primary" : "symbolFallback",
    style: "normal",
    verticalMetricSource:
      record.verticalMetricSource === "OS/2" ? "OS/2" : "hhea",
    numericVariants: {
      ...record.numericVariants,
      tabular: {
        ...record.numericVariants.tabular,
        mode:
          record.numericVariants.tabular.mode === "tnum" ? "tnum" : "inherent",
      },
    },
  };
}

test("real pinned fallback bindings retain asset identity and decomposed source ranges", () => {
  const primary = getAdmittedFont(metric);
  const bindings = manifest.fallbackBindings.filter((binding) => {
    return (
      binding.fontId === primary.fontId &&
      binding.instanceId === primary.instanceId
    );
  });
  assert.ok(bindings.length > 0);
  bindings.forEach((binding) => {
    const fallback = getAdmittedFont(
      binding.fallbackFontId === "symbols" ? symbols : controlSymbols,
    );
    const text = `e\u0301${String.fromCodePoint(binding.codepoint)}`;
    const run = getValue(
      getTextRunFromText({
        text,
        style: {
          ...style,
          font: primary,
          fallbacks: [{ binding, font: fallback }],
        },
      }),
    );
    assert.deepEqual(
      run.graphemes.map(({ start, end }) => {
        return [start, end];
      }),
      [
        [0, 2],
        [2, text.length],
      ],
    );
    assert.equal(run.graphemes[1].source.fontId, fallback.fontId);
    assert.equal(run.graphemes[1].source.weight, 400);
    assert.equal(run.graphemes[1].source.assetSha256, binding.assetSha256);
    assert.equal(run.graphemes[1].source.metricsSha256, binding.metricsSha256);
    const expected =
      (primary.glyphs[233].advance * 20) / primary.unitsPerEm +
      (fallback.glyphs[binding.codepoint].advance * 20) / fallback.unitsPerEm +
      2;
    assert.ok(Math.abs(run.advance - expected) < 1e-12);
  });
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

test("runs retain the normalized figure mode used to select glyphs", () => {
  const defaultRun = getValue(
    getTextRunFromText({
      text: "11",
      style: { ...style, figures: undefined },
    }),
  );
  const normalRun = getValue(getTextRunFromText({ text: "11", style }));
  const tabularRun = getValue(
    getTextRunFromText({
      text: "11",
      style: { ...style, figures: "tabular" },
    }),
  );
  assert.equal(defaultRun.figures, "normal");
  assert.equal(normalRun.figures, "normal");
  assert.equal(tabularRun.figures, "tabular");
});

test("tabular substitutions apply to punctuation, operators and spaces with signed tracking", () => {
  const punctuationFont: FontMetricRecord = {
    ...font,
    glyphs: {
      ...font.glyphs,
      "44": { glyphId: 8, advance: 600, bounds: null },
      "43": { glyphId: 9, advance: 600, bounds: null },
      "61": { glyphId: 10, advance: 600, bounds: null },
    },
    numericVariants: {
      ...font.numericVariants,
      tabular: {
        ...font.numericVariants.tabular,
        glyphs: {
          ...font.numericVariants.tabular.glyphs,
          "44": { glyphId: 11, advance: 400, bounds: null },
          "32": { glyphId: 12, advance: 400, bounds: null },
          "43": { glyphId: 13, advance: 800, bounds: null },
          "61": { glyphId: 14, advance: 800, bounds: null },
        },
      },
    },
  };
  [-1.25, 2.5].forEach((tracking) => {
    const run = getValue(
      getTextRunFromText({
        text: ", +=A",
        style: {
          ...style,
          font: punctuationFont,
          tracking,
          figures: "tabular",
        },
      }),
    );
    assert.equal(run.advance, 60 + 4 * tracking);
    assert.deepEqual(
      run.graphemes.map((grapheme) => {
        return grapheme.advance;
      }),
      [8, 8, 16, 16, 12],
    );
    assert.deepEqual(
      run.graphemes.map((grapheme) => {
        return grapheme.glyphId;
      }),
      [11, 12, 13, 14, 1],
    );
  });
});
