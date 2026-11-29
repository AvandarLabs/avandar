/** Size fitting and multi-style portability envelope layout contracts. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { prop } from "@avandar/utils";
import metric from "../data/figtreeStudio/400.json";
import { getFittedTextLayoutFromText } from "../getFittedTextLayoutFromText";
import { getTextEnvelopeFromStyles } from "../getTextEnvelopeFromStyles";
import type { FontMetricRecord } from "../FontMetricRecord.types";
import type { Result, TextLayout, TextStyle } from "../textMetrics.types";

const TEST_FONT: FontMetricRecord = {
  ...metric,
  role: "primary",
  style: "normal",
  verticalMetricSource: "hhea",
  unitsPerEm: 1000,
  ascender: 750,
  descender: 250,
  numericVariants: {
    normal: { glyphs: {} },
    tabular: { mode: "tnum", glyphs: {} },
  },
  glyphs: {
    "65": {
      glyphId: 1,
      advance: 600,
      bounds: { xMin: 0, xMax: 600, yMin: -250, yMax: 750 },
    },
    "32": { glyphId: 2, advance: 250, bounds: null },
    "233": {
      glyphId: 3,
      advance: 500,
      bounds: { xMin: 0, xMax: 500, yMin: 0, yMax: 750 },
    },
  },
};

const BASE_STYLE: TextStyle = {
  profile: "generic",
  font: TEST_FONT,
  fontSize: 20,
  lineHeight: 24,
  tracking: 0,
};

function _getValue(result: Result<TextLayout>): TextLayout {
  assert.equal(result.ok, true, JSON.stringify(result));
  if (!result.ok) {
    throw new Error("Expected a valid layout");
  }
  return result.value;
}

function _assertFiniteNumbers(value: unknown): void {
  if (typeof value === "number") {
    assert.equal(Number.isFinite(value), true, String(value));
  } else if (value && typeof value === "object") {
    Object.values(value).forEach(_assertFiniteNumbers);
  }
}

test("fitting selects the largest allowed size including both height and ink", () => {
  const layout = _getValue(
    getFittedTextLayoutFromText({
      text: "A",
      style: BASE_STYLE,
      constraints: { width: 12, height: 23, maxLines: 1 },
      sizes: [10, 20, 15],
    }),
  );
  assert.equal(layout.fontSize, 15);
  assert.equal(layout.height, 18);
  assert.equal(layout.lines[0].baseline, 12.75);
  assert.equal(
    getFittedTextLayoutFromText({
      text: "A",
      style: BASE_STYLE,
      constraints: { width: 1, maxLines: 1 },
      sizes: [10, 20],
    }).ok,
    false,
  );
});

test("an explicit style envelope reports only supplied styles and their failures", () => {
  const result = getTextEnvelopeFromStyles({
    text: "A",
    styles: [
      BASE_STYLE,
      { ...BASE_STYLE, fontSize: 10, lineHeight: 12 },
      { ...BASE_STYLE, fontSize: 40, lineHeight: 48 },
    ],
    constraints: { width: 12, maxLines: 1 },
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.width, 24);
    assert.equal(result.value.height, 48);
    assert.deepEqual(result.value.layouts.map(prop("styleIndex")), [0, 1]);
    assert.deepEqual(result.value.failures.map(prop("styleIndex")), [2]);
  }
});

test("unmeasurable supplied styles prevent a complete portability envelope", () => {
  const result = getTextEnvelopeFromStyles({
    text: "A",
    styles: [BASE_STYLE, { ...BASE_STYLE, font: { ...TEST_FONT, glyphs: {} } }],
    constraints: { width: 12, maxLines: 1 },
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.complete, false);
    assert.equal(result.value.failures[0].issues[0].reason, "missing-glyph");
  }
});

test("envelopes retain required height and line count from geometric failures", () => {
  const result = getTextEnvelopeFromStyles({
    text: "A\nA",
    styles: [BASE_STYLE],
    constraints: { width: 12, height: 24, maxLines: 1 },
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.height, 48);
    assert.equal(result.value.maxLines, 2);
    assert.equal(result.value.width, 12);
    assert.equal(result.value.complete, true);
  }
});

test("fitting and envelopes reject empty or unbounded candidate sets", () => {
  [
    [],
    [NaN],
    [0],
    Array.from({ length: 257 }, () => {
      return 20;
    }),
  ].forEach((sizes) => {
    assert.equal(
      getFittedTextLayoutFromText({
        text: "A",
        style: BASE_STYLE,
        constraints: { width: 12, maxLines: 1 },
        sizes,
      }).ok,
      false,
    );
  });
  assert.equal(
    getTextEnvelopeFromStyles({
      text: "A",
      styles: [],
      constraints: { width: 12, maxLines: 1 },
    }).ok,
    false,
  );
});

test("overflow envelopes preserve known token line boxes and prior paragraphs", () => {
  [
    { text: "AA", height: 24, lines: 1 },
    { text: "A\nAA", height: 48, lines: 2 },
    { text: "A A\nAA", height: 72, lines: 3 },
  ].forEach(({ text, height, lines }) => {
    const result = getTextEnvelopeFromStyles({
      text,
      styles: [BASE_STYLE],
      constraints: { width: 12, maxLines: 1 },
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.value.complete, false);
      assert.equal(result.value.width, 24);
      assert.equal(result.value.height, height);
      assert.equal(result.value.maxLines, lines);
      assert.deepEqual(result.value.bounds, {
        xMin: 0,
        xMax: 24,
        yMin: 0,
        yMax: height,
        width: 24,
        height,
      });
      const issue = result.value.failures[0].issues[0];
      assert.equal(issue.requiredHeight, height);
      assert.equal(issue.requiredLines, lines);
      assert.equal(issue.requiredBounds, undefined);
    }
  });
});

test("fitting rejects jointly negative original dimensions before size replacement", () => {
  const result = getFittedTextLayoutFromText({
    text: "A",
    style: { ...BASE_STYLE, fontSize: -20, lineHeight: -24 },
    constraints: { width: 12, maxLines: 1 },
    sizes: [20],
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.deepEqual(
      result.issues.map(({ reason, field }) => {
        return [reason, field];
      }),
      [
        ["invalid-input", "fontSize"],
        ["invalid-input", "lineHeight"],
      ],
    );
  }
});

test("nonfinite overflow-local geometry retains finite requirements and input issues", () => {
  ["AA", "A\nAA"].forEach((text) => {
    const result = getTextEnvelopeFromStyles({
      text,
      styles: [{ ...BASE_STYLE, lineHeight: 1e308 }],
      constraints: { width: 12, maxLines: 1 },
    });
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.value.complete, false);
      assert.equal(result.value.width, 24);
      assert.ok(result.value.height > 0);
      assert.equal(result.value.maxLines, text === "AA" ? 1 : 2);
      assert.ok(
        result.value.failures[0].issues.some(({ reason, field }) => {
          return reason === "invalid-input" && field === "geometry";
        }),
      );
      _assertFiniteNumbers(result.value);
    }
  });
});

test("nonfinite accumulated paragraph geometry retains earlier finite bounds", () => {
  const paragraphs = [
    ...Array.from({ length: 180 }, () => {
      return "A";
    }),
    "AA",
  ];
  const result = getTextEnvelopeFromStyles({
    text: paragraphs.join("\n"),
    styles: [{ ...BASE_STYLE, lineHeight: 1e306 }],
    constraints: { width: 12, maxLines: 1 },
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.complete, false);
    assert.equal(result.value.width, 24);
    assert.ok(result.value.bounds.height > 1e308);
    assert.equal(result.value.maxLines, paragraphs.length);
    assert.ok(
      result.value.failures[0].issues.some(({ reason, field }) => {
        return reason === "invalid-input" && field === "geometry";
      }),
    );
    _assertFiniteNumbers(result.value);
  }
});

test("unrepresentable unions of finite style bounds return finite geometry issues", () => {
  const paragraphs = [
    ...Array.from({ length: 180 }, () => {
      return "A";
    }),
    "AA",
  ];
  const result = getTextEnvelopeFromStyles({
    text: paragraphs.join("\n"),
    styles: [
      { ...BASE_STYLE, lineHeight: 1e306 },
      { ...BASE_STYLE, fontSize: 2.8e306, lineHeight: 1 },
    ],
    constraints: { width: 12, maxLines: 1 },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issues[0].reason, "invalid-input");
    assert.equal(result.issues[0].field, "geometry");
    assert.ok((result.issues[0].requiredHeight ?? 0) > 1e308);
    _assertFiniteNumbers(result.issues);
  }
});
