/** Measured run validation, coverage, and pinned fallback contracts. */
import assert from "node:assert/strict";
import { test } from "node:test";
import manifest from "../../../scripts/fonts/manifest.json";
import controlSymbols from "../data/controlSymbols/400.json";
import metric from "../data/figtreeStudio/400.json";
import symbols from "../data/symbols/400.json";
import { getTextRunFromText } from "../getTextRunFromText";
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

function _getAdmittedFont(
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

test("unresolved marks complex scripts emoji and bidi controls return source diagnostics", () => {
  ["A\u0301\u0301", "א", "क", "👩‍💻", "A\u202e"].forEach((text) => {
    const result = getTextRunFromText({ text, style: BASE_STYLE });
    assert.equal(result.ok, false, text);
    if (!result.ok) {
      assert.equal(result.issues[0].reason, "unsupported-sequence");
      assert.equal(result.issues[0].fontId, TEST_FONT.fontId);
      assert.equal(typeof result.issues[0].start, "number");
    }
  });
});

test("missing glyphs report original ranges rather than estimated geometry", () => {
  const result = getTextRunFromText({ text: "e\u0301Z", style: BASE_STYLE });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issues[0].reason, "missing-glyph");
    assert.equal(result.issues[0].codepoint, 90);
    assert.deepEqual([result.issues[0].start, result.issues[0].end], [2, 3]);
  }
});

test("pinned fallback uses its actual weight vertical metrics and source identity", () => {
  const fallback: FontMetricRecord = {
    ...TEST_FONT,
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
    ...BASE_STYLE,
    font: { ...TEST_FONT, weight: 700 },
    fallbacks: [
      {
        font: fallback,
        binding: {
          fontId: TEST_FONT.fontId,
          instanceId: TEST_FONT.instanceId,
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
  const run = _getValue(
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
      getTextRunFromText({ text: "A", style: { ...BASE_STYLE, ...change } }).ok,
      false,
    );
  });
});

test("unadmitted tabular features and malformed vertical metrics are rejected", () => {
  [
    {
      ...BASE_STYLE,
      figures: "tabular" as const,
      font: {
        ...TEST_FONT,
        features: { ...TEST_FONT.features, tabular: false },
      },
    },
    { ...BASE_STYLE, font: { ...TEST_FONT, ascender: NaN } },
    { ...BASE_STYLE, font: { ...TEST_FONT, descender: -1 } },
    {
      ...BASE_STYLE,
      font: {
        ...TEST_FONT,
        features: { ...TEST_FONT.features, kerning: true },
      },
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
    const result = getTextRunFromText({ text, style: BASE_STYLE });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.issues[0].reason, "limit-exceeded");
    }
  });
});

test("every admitted primary character including Latin1 symbols is measurable", () => {
  const admittedFont: FontMetricRecord = {
    ...TEST_FONT,
    glyphs: metric.glyphs,
    numericVariants: {
      ...TEST_FONT.numericVariants,
      normal: metric.numericVariants.normal,
    },
  };
  Object.keys(metric.glyphs).forEach((key) => {
    const text = String.fromCodePoint(Number(key));
    const result = getTextRunFromText({
      text,
      style: { ...BASE_STYLE, font: admittedFont },
    });
    assert.equal(result.ok, true, `${key}: ${text}: ${JSON.stringify(result)}`);
  });
});

test("unknown metric schema or algorithm versions fail before an empty run", () => {
  [{ schemaVersion: 2 }, { algorithmVersion: "unknown" }].forEach((version) => {
    const result = getTextRunFromText({
      text: "",
      style: { ...BASE_STYLE, font: { ...TEST_FONT, ...version } },
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.issues[0].reason, "unsupported-instance");
    }
  });
});

test("real pinned fallback bindings retain asset identity and decomposed source ranges", () => {
  const primary = _getAdmittedFont(metric);
  const bindings = manifest.fallbackBindings.filter((binding) => {
    return (
      binding.fontId === primary.fontId &&
      binding.instanceId === primary.instanceId
    );
  });
  assert.ok(bindings.length > 0);
  bindings.forEach((binding) => {
    const fallback = _getAdmittedFont(
      binding.fallbackFontId === "symbols" ? symbols : controlSymbols,
    );
    const text = `e\u0301${String.fromCodePoint(binding.codepoint)}`;
    const run = _getValue(
      getTextRunFromText({
        text,
        style: {
          ...BASE_STYLE,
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
