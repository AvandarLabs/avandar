import assert from "node:assert/strict";
import { test } from "node:test";
import metric from "../data/figtreeStudio/400.json";
import { getFittedTextLayoutFromText } from "../getFittedTextLayoutFromText";
import { getTextEnvelopeFromStyles } from "../getTextEnvelopeFromStyles";
import { getTextLayoutFromText } from "../getTextLayoutFromText";
import type { FontMetricRecord } from "../FontMetricRecord.types";
import type { Result, TextLayout, TextStyle } from "../textMetrics.types";

const font: FontMetricRecord = {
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
const style: TextStyle = {
  profile: "generic",
  font,
  fontSize: 20,
  lineHeight: 24,
  tracking: 0,
};
function getValue(result: Result<TextLayout>): TextLayout {
  assert.equal(result.ok, true, JSON.stringify(result));
  if (!result.ok) {
    throw new Error("Expected a valid layout");
  }
  return result.value;
}

test("a 24 pixel line box with ascent 15 descent 5 places its baseline at 17", () => {
  const layout = getValue(
    getTextLayoutFromText({
      text: "A",
      style,
      constraints: { width: 12, height: 24, maxLines: 1 },
    }),
  );
  assert.equal(layout.lines[0].baseline, 17);
  assert.equal(layout.height, 24);
  assert.equal(layout.lines[0].bounds.yMin, 2);
});

test("a word boundary fits exactly and wraps just below its required width", () => {
  const exact = getValue(
    getTextLayoutFromText({
      text: "A A",
      style,
      constraints: { width: 29, maxLines: 2 },
    }),
  );
  assert.deepEqual(
    exact.lines.map(({ text }) => {
      return text;
    }),
    ["A A"],
  );
  const wrapped = getValue(
    getTextLayoutFromText({
      text: "A A",
      style,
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
  const layout = getValue(
    getTextLayoutFromText({
      text: "A\n\nA\n",
      style,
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
  const layout = getValue(
    getTextLayoutFromText({
      text: " \te\u0301\n\tA  ",
      style,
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
    style,
    constraints: { width: 12, maxLines: 3, breakLongWords: true },
  };
  const layout = getValue(getTextLayoutFromText(options));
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
    style,
    constraints: { width: 9, maxLines: 2, breakLongWords: true },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.deepEqual([result.issues[0].start, result.issues[0].end], [0, 2]);
    assert.equal(result.issues[0].required, 10);
  }
});

test("tabs are recalculated at wrapped line starts with four-space stops", () => {
  const layout = getValue(
    getTextLayoutFromText({
      text: "A A\tA",
      style,
      constraints: { width: 32, maxLines: 2 },
    }),
  );
  assert.deepEqual(
    layout.lines.map(({ text }) => {
      return text;
    }),
    ["A", "A\tA"],
  );
  assert.deepEqual(
    layout.lines[1].run.graphemes.map(({ x }) => {
      return x;
    }),
    [0, 12, 20],
  );
});

test("ink overhang participates in width admission", () => {
  const overhangStyle = {
    ...style,
    font: {
      ...font,
      glyphs: {
        ...font.glyphs,
        "65": {
          ...font.glyphs[65],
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
      style,
      constraints: { width: 12, maxLines: 1 },
      reason: "line-overflow",
    },
    {
      text: "A",
      style,
      constraints: { width: 12, maxLines: 1, height: 23.99 },
      reason: "height-overflow",
    },
    {
      text: "A\nA",
      style: { ...style, lineHeight: 19 },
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
      style,
      constraints: { width: 12, maxLines: 1, ...change },
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.issues[0].reason, "invalid-input");
    }
  });
});

test("fitting selects the largest allowed size including both height and ink", () => {
  const layout = getValue(
    getFittedTextLayoutFromText({
      text: "A",
      style,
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
      style,
      constraints: { width: 1, maxLines: 1 },
      sizes: [10, 20],
    }).ok,
    false,
  );
});

test("empty content has no lines or bounds while space-only lines reserve height", () => {
  const empty = getValue(
    getTextLayoutFromText({
      text: "",
      style,
      constraints: { width: 12, maxLines: 1 },
    }),
  );
  assert.equal(empty.height, 0);
  assert.equal(empty.lines.length, 0);
  const spaces = getValue(
    getTextLayoutFromText({
      text: "  ",
      style,
      constraints: { width: 12, maxLines: 1 },
    }),
  );
  assert.equal(spaces.width, 10);
  assert.equal(spaces.height, 24);
  assert.equal(spaces.lines[0].baseline, 17);
});

test("an explicit style envelope reports only supplied styles and their failures", () => {
  const result = getTextEnvelopeFromStyles({
    text: "A",
    styles: [
      style,
      { ...style, fontSize: 10, lineHeight: 12 },
      { ...style, fontSize: 40, lineHeight: 48 },
    ],
    constraints: { width: 12, maxLines: 1 },
  });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.width, 24);
    assert.equal(result.value.height, 48);
    assert.deepEqual(
      result.value.layouts.map(({ styleIndex }) => {
        return styleIndex;
      }),
      [0, 1],
    );
    assert.deepEqual(
      result.value.failures.map(({ styleIndex }) => {
        return styleIndex;
      }),
      [2],
    );
  }
});

test("unmeasurable supplied styles prevent a complete portability envelope", () => {
  const result = getTextEnvelopeFromStyles({
    text: "A",
    styles: [style, { ...style, font: { ...font, glyphs: {} } }],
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
    styles: [style],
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

test("changing a wrap policy cannot reuse the previous cached admission", () => {
  const options = {
    text: "AA",
    style,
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
    style: { ...style, lineHeight: 1e308 },
    constraints: { width: 12, maxLines: 2 },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issues[0].reason, "invalid-input");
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
        style,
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

test("paint extending outside the face line cell reports the required line height", () => {
  const inkStyle = {
    ...style,
    font: {
      ...font,
      glyphs: {
        ...font.glyphs,
        "65": {
          ...font.glyphs[65],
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
  const layout = getValue(
    getTextLayoutFromText({
      text: "A AAA",
      style,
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

test("overflow envelopes preserve known token line boxes and prior paragraphs", () => {
  [
    { text: "AA", height: 24, lines: 1 },
    { text: "A\nAA", height: 48, lines: 2 },
    { text: "A A\nAA", height: 72, lines: 3 },
  ].forEach(({ text, height, lines }) => {
    const result = getTextEnvelopeFromStyles({
      text,
      styles: [style],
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
    style: { ...style, fontSize: -20, lineHeight: -24 },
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

function assertFiniteNumbers(value: unknown): void {
  if (typeof value === "number") {
    assert.equal(Number.isFinite(value), true, String(value));
  } else if (value !== null && typeof value === "object") {
    Object.values(value).forEach(assertFiniteNumbers);
  }
}

test("nonfinite overflow-local geometry retains finite requirements and input issues", () => {
  ["AA", "A\nAA"].forEach((text) => {
    const result = getTextEnvelopeFromStyles({
      text,
      styles: [{ ...style, lineHeight: 1e308 }],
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
      assertFiniteNumbers(result.value);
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
    styles: [{ ...style, lineHeight: 1e306 }],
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
    assertFiniteNumbers(result.value);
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
      { ...style, lineHeight: 1e306 },
      { ...style, fontSize: 2.8e306, lineHeight: 1 },
    ],
    constraints: { width: 12, maxLines: 1 },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.issues[0].reason, "invalid-input");
    assert.equal(result.issues[0].field, "geometry");
    assert.ok((result.issues[0].requiredHeight ?? 0) > 1e308);
    assertFiniteNumbers(result.issues);
  }
});
