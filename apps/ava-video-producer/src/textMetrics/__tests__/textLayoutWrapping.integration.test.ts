/** Wrapping, baseline, tab, ink overhang and layout validation contracts. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { prop } from "@avandar/utils";
import metric from "../data/figtreeStudio/400.json";
import { getTextLayoutFromText } from "../getTextLayoutFromText";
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

test("a 24 pixel line box with ascent 15 descent 5 places its baseline at 17", () => {
  const layout = _getValue(
    getTextLayoutFromText({
      text: "A",
      style: BASE_STYLE,
      constraints: { width: 12, height: 24, maxLines: 1 },
    }),
  );
  assert.equal(layout.lines[0].baseline, 17);
  assert.equal(layout.height, 24);
  assert.equal(layout.lines[0].bounds.yMin, 2);
});

test("a word boundary fits exactly and wraps just below its required width", () => {
  const exact = _getValue(
    getTextLayoutFromText({
      text: "A A",
      style: BASE_STYLE,
      constraints: { width: 29, maxLines: 2 },
    }),
  );
  assert.deepEqual(exact.lines.map(prop("text")), ["A A"]);
  const wrapped = _getValue(
    getTextLayoutFromText({
      text: "A A",
      style: BASE_STYLE,
      constraints: { width: 28.99, maxLines: 2 },
    }),
  );
  assert.deepEqual(
    wrapped.lines.map(({ text, start, end }) => {
      return [text, start, end];
    }),
    [
      ["A", 0, 1],
      ["A", 2, 3],
    ],
  );
});

test("explicit newlines retain blank lines and original line ranges", () => {
  const layout = _getValue(
    getTextLayoutFromText({
      text: "A\n\nA\n",
      style: BASE_STYLE,
      constraints: { width: 12, maxLines: 4 },
    }),
  );
  assert.deepEqual(
    layout.lines.map(({ text, start, end, baseline }) => {
      return [text, start, end, baseline];
    }),
    [
      ["A", 0, 1, 17],
      ["", 2, 2, 41],
      ["A", 3, 4, 65],
      ["", 5, 5, 89],
    ],
  );
  assert.equal(layout.height, 96);
});

test("normalizing whitespace preserves ranges around decomposed text", () => {
  const layout = _getValue(
    getTextLayoutFromText({
      text: " \te\u0301\n\tA  ",
      style: BASE_STYLE,
      constraints: { width: 27, maxLines: 1, normalizeWhitespace: true },
    }),
  );
  assert.equal(layout.lines[0].text, "é A");
  assert.deepEqual(
    layout.lines[0].run.graphemes.map(({ start, end }) => {
      return [start, end];
    }),
    [
      [2, 4],
      [4, 6],
      [6, 7],
    ],
  );
});

test("oversized words split only at whole NFC graphemes when opted in", () => {
  const options = {
    text: "e\u0301AA",
    style: BASE_STYLE,
    constraints: { width: 12, maxLines: 3, breakLongWords: true },
  };
  const layout = _getValue(getTextLayoutFromText(options));
  assert.deepEqual(
    layout.lines.map(({ text, start, end }) => {
      return [text, start, end];
    }),
    [
      ["é", 0, 2],
      ["A", 2, 3],
      ["A", 3, 4],
    ],
  );
  const rejected = getTextLayoutFromText({
    ...options,
    constraints: { ...options.constraints, breakLongWords: false },
  });
  assert.equal(rejected.ok, false);
  if (!rejected.ok) {
    assert.equal(rejected.issues[0].reason, "word-overflow");
    assert.equal(rejected.issues[0].word, "éAA");
  }
});

test("an individual oversized grapheme returns its authored range", () => {
  const result = getTextLayoutFromText({
    text: "e\u0301",
    style: BASE_STYLE,
    constraints: { width: 9, maxLines: 2, breakLongWords: true },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.deepEqual([result.issues[0].start, result.issues[0].end], [0, 2]);
    assert.equal(result.issues[0].required, 10);
  }
});

test("tabs are recalculated at wrapped line starts with four-space stops", () => {
  const layout = _getValue(
    getTextLayoutFromText({
      text: "A A\tA",
      style: BASE_STYLE,
      constraints: { width: 32, maxLines: 2 },
    }),
  );
  assert.deepEqual(layout.lines.map(prop("text")), ["A", "A\tA"]);
  assert.deepEqual(layout.lines[1].run.graphemes.map(prop("x")), [0, 12, 20]);
});

test("ink overhang participates in width admission", () => {
  const overhangStyle = {
    ...BASE_STYLE,
    font: {
      ...TEST_FONT,
      glyphs: {
        ...TEST_FONT.glyphs,
        "65": {
          ...TEST_FONT.glyphs[65],
          bounds: { xMin: -100, xMax: 700, yMin: -250, yMax: 750 },
        },
      },
    },
  };
  const result = getTextLayoutFromText({
    text: "A",
    style: overhangStyle,
    constraints: { width: 12, maxLines: 1 },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issues[0].required, 16);
  }
});

test("line count height and overlapping line boxes produce distinct failures", () => {
  const cases = [
    {
      text: "A\nA",
      style: BASE_STYLE,
      constraints: { width: 12, maxLines: 1 },
      reason: "line-overflow",
    },
    {
      text: "A",
      style: BASE_STYLE,
      constraints: { width: 12, maxLines: 1, height: 23.99 },
      reason: "height-overflow",
    },
    {
      text: "A\nA",
      style: { ...BASE_STYLE, lineHeight: 19 },
      constraints: { width: 12, maxLines: 2 },
      reason: "line-overlap",
    },
  ];
  cases.forEach(({ reason, ...options }) => {
    const result = getTextLayoutFromText(options);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.issues[0].reason, reason);
    }
  });
});

test("invalid dimensions and unbounded line counts return structured input failures", () => {
  [
    { width: NaN },
    { width: 0 },
    { height: Infinity },
    { height: -1 },
    { maxLines: 0 },
    { maxLines: 1.5 },
    { maxLines: 257 },
  ].forEach((change) => {
    const result = getTextLayoutFromText({
      text: "A",
      style: BASE_STYLE,
      constraints: { width: 12, maxLines: 1, ...change },
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.issues[0].reason, "invalid-input");
    }
  });
});

test("empty content has no lines or bounds while space-only lines reserve height", () => {
  const empty = _getValue(
    getTextLayoutFromText({
      text: "",
      style: BASE_STYLE,
      constraints: { width: 12, maxLines: 1 },
    }),
  );
  assert.equal(empty.height, 0);
  assert.equal(empty.lines.length, 0);
  assert.equal(empty.inkBounds, undefined);
  const spaces = _getValue(
    getTextLayoutFromText({
      text: "  ",
      style: BASE_STYLE,
      constraints: { width: 12, maxLines: 1 },
    }),
  );
  assert.equal(spaces.width, 10);
  assert.equal(spaces.height, 24);
  assert.equal(spaces.lines[0].baseline, 17);
  assert.equal(spaces.inkBounds, undefined);
});

test("changing a wrap policy cannot reuse the previous cached admission", () => {
  const options = {
    text: "AA",
    style: BASE_STYLE,
    constraints: { width: 12, maxLines: 2, breakLongWords: true },
  };
  assert.equal(getTextLayoutFromText(options).ok, true);
  assert.equal(
    getTextLayoutFromText({
      ...options,
      constraints: { ...options.constraints, breakLongWords: false },
    }).ok,
    false,
  );
});

test("nonfinite derived block geometry fails rather than admitting infinite height", () => {
  const result = getTextLayoutFromText({
    text: "\n",
    style: { ...BASE_STYLE, lineHeight: 1e308 },
    constraints: { width: 12, maxLines: 2 },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issues[0].reason, "invalid-input");
  }
});

test("paint extending outside the face line cell reports the required line height", () => {
  const inkStyle = {
    ...BASE_STYLE,
    font: {
      ...TEST_FONT,
      glyphs: {
        ...TEST_FONT.glyphs,
        "65": {
          ...TEST_FONT.glyphs[65],
          bounds: { xMin: 0, xMax: 600, yMin: 100, yMax: 1100 },
        },
      },
    },
  };
  const result = getTextLayoutFromText({
    text: "A",
    style: inkStyle,
    constraints: { width: 12, maxLines: 1 },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issues[0].reason, "line-overlap");
    assert.equal(result.issues[0].required, 34);
  }
  assert.equal(
    getTextLayoutFromText({
      text: "A",
      style: { ...inkStyle, lineHeight: 34 },
      constraints: { width: 12, maxLines: 1 },
    }).ok,
    true,
  );
});

test("oversized tokens use remaining line space before whole-grapheme splitting", () => {
  const layout = _getValue(
    getTextLayoutFromText({
      text: "A AAA",
      style: BASE_STYLE,
      constraints: { width: 29, maxLines: 2, breakLongWords: true },
    }),
  );
  assert.deepEqual(
    layout.lines.map(({ text, start, end }) => {
      return [text, start, end];
    }),
    [
      ["A A", 0, 3],
      ["AA", 3, 5],
    ],
  );
});
