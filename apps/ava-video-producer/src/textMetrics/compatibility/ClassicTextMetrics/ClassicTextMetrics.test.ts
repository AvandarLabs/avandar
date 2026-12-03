import assert from "node:assert/strict";
import test from "node:test";
import { ClassicTextMetrics } from "./ClassicTextMetrics";

// Literal outputs captured before extraction at revision b46666f57.
const ASCII_REFERENCE = [
  {
    fontSize: 12,
    arial: [
      4, 5, 6, 7, 7, 11, 9, 3, 5, 5, 5, 8, 4, 5, 4, 4, 7, 7, 7, 7, 7, 7, 7, 7,
      7, 7, 5, 5, 8, 8, 8, 8, 13, 9, 9, 9, 9, 9, 8, 10, 9, 4, 7, 9, 8, 11, 9,
      10, 9, 10, 9, 9, 8, 9, 9, 12, 9, 9, 8, 5, 4, 5, 8, 7, 5, 7, 8, 7, 8, 7, 5,
      8, 8, 4, 4, 7, 4, 11, 8, 8, 8, 8, 5, 7, 5, 8, 7, 10, 7, 7, 6, 5, 4, 5, 8,
    ],
    mono: [
      8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8,
      8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8,
      8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8,
      8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8,
    ],
  },
  {
    fontSize: 16,
    arial: [
      5, 6, 8, 9, 9, 15, 12, 4, 6, 6, 7, 10, 5, 6, 5, 5, 9, 9, 9, 9, 9, 9, 9, 9,
      9, 9, 6, 6, 10, 10, 10, 10, 17, 12, 12, 12, 12, 11, 10, 13, 12, 5, 9, 12,
      10, 14, 12, 13, 11, 13, 12, 11, 10, 12, 11, 16, 11, 11, 10, 6, 5, 6, 10,
      9, 6, 9, 10, 9, 10, 9, 6, 10, 10, 5, 5, 9, 5, 15, 10, 10, 10, 10, 7, 9, 6,
      10, 9, 13, 9, 9, 8, 7, 5, 7, 10,
    ],
    mono: [
      10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10,
      10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10,
      10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10,
      10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10,
      10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10,
      10, 10, 10, 10, 10,
    ],
  },
  {
    fontSize: 32,
    arial: [
      9, 11, 16, 18, 18, 29, 24, 8, 11, 11, 13, 19, 9, 11, 9, 9, 18, 18, 18, 18,
      18, 18, 18, 18, 18, 18, 11, 11, 19, 19, 19, 20, 33, 24, 24, 24, 24, 22,
      20, 25, 24, 9, 18, 24, 20, 27, 24, 25, 22, 25, 24, 22, 20, 24, 22, 31, 22,
      22, 20, 11, 9, 11, 19, 18, 11, 18, 20, 18, 20, 18, 11, 20, 20, 9, 9, 18,
      9, 29, 20, 20, 20, 20, 13, 18, 11, 20, 18, 25, 18, 18, 16, 13, 9, 13, 19,
    ],
    mono: [
      20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20,
      20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20,
      20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20,
      20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20,
      20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20,
      20, 20, 20, 20, 20,
    ],
  },
  {
    fontSize: 1000,
    arial: [
      278, 334, 475, 557, 557, 890, 723, 238, 334, 334, 390, 584, 278, 334, 278,
      278, 557, 557, 557, 557, 557, 557, 557, 557, 557, 557, 334, 334, 584, 584,
      584, 611, 1016, 723, 723, 723, 723, 667, 611, 778, 723, 278, 557, 723,
      611, 834, 723, 778, 667, 778, 723, 667, 611, 723, 667, 944, 667, 667, 611,
      334, 278, 334, 584, 557, 334, 557, 611, 557, 611, 557, 334, 611, 611, 278,
      278, 557, 278, 890, 611, 611, 611, 611, 390, 557, 334, 611, 557, 778, 557,
      557, 500, 390, 280, 390, 584,
    ],
    mono: [
      601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601,
      601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601,
      601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601,
      601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601,
      601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601,
      601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601, 601,
      601, 601, 601, 601, 601,
    ],
  },
];

ASCII_REFERENCE.forEach(({ fontSize, arial, mono }) => {
  test(`all printable ASCII advances retain whole-pixel rounding at ${fontSize}px`, () => {
    arial.forEach((expected, index) => {
      const text = String.fromCodePoint(32 + index);
      assert.equal(
        ClassicTextMetrics.width({ text, fontSize }),
        expected,
        text,
      );
      assert.equal(
        ClassicTextMetrics.width({ text, fontSize, mono: true }),
        mono[index],
        text,
      );
    });
  });
});

test("Courier arrow and unknown glyphs retain distinct legacy advances", () => {
  assert.equal(
    ClassicTextMetrics.width({ text: "→", mono: true, fontSize: 16 }),
    10,
  );
  assert.equal(ClassicTextMetrics.width({ text: "界", fontSize: 16 }), 18);
  assert.equal(
    ClassicTextMetrics.width({ text: "界", mono: true, fontSize: 16 }),
    18,
  );
  assert.equal(ClassicTextMetrics.width({ text: "iii", fontSize: 16 }), 15);
  assert.equal(ClassicTextMetrics.width({ text: "", fontSize: 16 }), 0);
});

test("conservative width rejects nonpositive or nonfinite sizes", () => {
  [0, -1, NaN, Infinity].forEach((fontSize) => {
    assert.throws(() => {
      return ClassicTextMetrics.width({ text: "A", fontSize });
    }, /positive finite font size/);
  });
});

test("stock class floors retain fractional boundary widths", () => {
  [
    { text: "i", width: 6.4 },
    { text: "A", width: 12.8 },
    { text: "a", width: 11.2 },
    { text: "W", width: 16 },
    { text: "界", width: 18 },
    { text: "a a", width: 28 },
  ].forEach(({ text, width }) => {
    const options = { text, width, fontSize: 16, maxLines: 1 };
    assert.deepEqual(ClassicTextMetrics.wrapStockText(options), [text.trim()]);
    if (text.trim()) {
      assert.throws(() => {
        return ClassicTextMetrics.wrapStockText({
          ...options,
          width: width - 0.001,
        });
      }, /fit/);
    }
  });
});

test("stock wrapping preserves empty paragraphs and optional whitespace normalization", () => {
  const options = {
    text: " a\n\n b\t c ",
    width: 80,
    fontSize: 16,
    maxLines: 3,
  };
  assert.deepEqual(ClassicTextMetrics.wrapStockText(options), ["a", "", "b c"]);
  assert.deepEqual(
    ClassicTextMetrics.wrapStockText({ ...options, normalizeWhitespace: true }),
    ["a b c"],
  );
  assert.deepEqual(ClassicTextMetrics.wrapStockText({ ...options, text: "" }), [
    "",
  ]);
});

test("stock oversized tokens fill residual capacity without splitting graphemes", () => {
  const options = {
    text: "界 界界界界",
    width: 54,
    fontSize: 16,
    maxLines: 2,
    breakLongWords: true,
  };
  assert.deepEqual(ClassicTextMetrics.wrapStockText(options), [
    "界 界",
    "界界界",
  ]);
});

test("stock wrapping retains combining marks, joined emoji and keycap floors", () => {
  const options = {
    width: 32,
    fontSize: 14,
    maxLines: 3,
    breakLongWords: true,
  };
  assert.deepEqual(
    ClassicTextMetrics.wrapStockText({ ...options, text: "👩🏽‍💻👩🏽‍💻" }),
    ["👩🏽‍💻", "👩🏽‍💻"],
  );
  assert.deepEqual(
    ClassicTextMetrics.wrapStockText({ ...options, text: "ééé", width: 12 }),
    ["é", "é", "é"],
  );
  assert.throws(() => {
    return ClassicTextMetrics.wrapStockText({
      ...options,
      text: "1️⃣",
      width: 12,
    });
  }, /whole grapheme/);
  assert.throws(() => {
    return ClassicTextMetrics.wrapStockText({
      ...options,
      text: "👩🏽‍💻",
      width: 20,
    });
  }, /whole grapheme/);
});

test("stock wrap enforces its exact fixed size and one-to-eight-line bounds", () => {
  const options = { text: "a", width: 100, fontSize: 16, maxLines: 1 };
  [12, 14, 16, 18, 20, 24, 28, 32].forEach((fontSize) => {
    assert.deepEqual(
      ClassicTextMetrics.wrapStockText({ ...options, fontSize }),
      ["a"],
    );
  });
  [0, 13, 17, 30, 33, NaN, Infinity].forEach((fontSize) => {
    assert.throws(() => {
      return ClassicTextMetrics.wrapStockText({ ...options, fontSize });
    }, /Unsupported fixed text size/);
  });
  [0, -1, NaN, Infinity].forEach((width) => {
    assert.throws(() => {
      return ClassicTextMetrics.wrapStockText({ ...options, width });
    }, /positive finite width/);
  });
  [0, 1.5, 9, NaN, Infinity].forEach((maxLines) => {
    assert.throws(() => {
      return ClassicTextMetrics.wrapStockText({ ...options, maxLines });
    }, /one to eight/);
  });
  assert.throws(() => {
    return ClassicTextMetrics.wrapStockText({ ...options, text: "a\nb" });
  }, /declared line count/);
});

test("stage units retain their separate class thresholds and code-point policy", () => {
  assert.equal(ClassicTextMetrics.stageTextUnits(" i!"), 0.8999999999999999);
  assert.equal(ClassicTextMetrics.stageTextUnits("MW@%"), 3.8);
  assert.equal(ClassicTextMetrics.stageTextUnits("Aa0"), 1.8599999999999999);
  assert.equal(ClassicTextMetrics.stageTextUnits("界→"), 2);
  assert.equal(ClassicTextMetrics.stageTextUnits("é"), 1.62);
});

test("stage wrapping retains word boundaries, blank input and oversized-word errors", () => {
  assert.deepEqual(
    ClassicTextMetrics.wrapStageText({
      text: " A   A\nA ",
      maxWidth: 20,
      fontSize: 16,
    }),
    ["A", "A", "A"],
  );
  assert.deepEqual(
    ClassicTextMetrics.wrapStageText({
      text: " \n ",
      maxWidth: 20,
      fontSize: 16,
    }),
    [],
  );
  assert.throws(() => {
    return ClassicTextMetrics.wrapStageText({
      text: "WWW",
      maxWidth: 20,
      fontSize: 16,
    });
  }, /Word is too long.*WWW/);
});

test("stage fitting retains the one-pixel ladder and exact 1.22 line height", () => {
  const options = { lines: ["A"], width: 1000, height: 92 * 1.22 };
  assert.deepEqual(ClassicTextMetrics.fitStageTextLines(options), {
    fontSize: 92,
    lines: ["A"],
  });
  assert.deepEqual(
    ClassicTextMetrics.fitStageTextLines({
      ...options,
      height: options.height - 0.001,
    }),
    { fontSize: 91, lines: ["A"] },
  );
  assert.deepEqual(
    ClassicTextMetrics.fitStageTextLines({
      lines: ["AA"],
      width: 49.6,
      height: 49,
      requested: 42,
    }),
    { fontSize: 40, lines: ["AA"] },
  );
  assert.throws(() => {
    return ClassicTextMetrics.fitStageTextLines({
      ...options,
      height: 40 * 1.22 - 0.001,
    });
  }, /cannot fit legibly/);
});

test("stage fitting preserves finite-size errors and empty or unfit content failures", () => {
  const options = { lines: ["A"], width: 1000, height: 1000 };
  [NaN, Infinity].forEach((requested) => {
    assert.throws(() => {
      return ClassicTextMetrics.fitStageTextLines({ ...options, requested });
    }, /fontSize must be finite/);
  });
  [39, 161].forEach((requested) => {
    assert.throws(() => {
      return ClassicTextMetrics.fitStageTextLines({ ...options, requested });
    }, /fontSize must be from 40 to 160/);
  });
  assert.throws(() => {
    return ClassicTextMetrics.fitStageTextLines({ ...options, lines: [""] });
  }, /cannot fit legibly/);
  assert.throws(() => {
    return ClassicTextMetrics.fitStageTextLines({
      ...options,
      lines: ["WWWW"],
      width: 1,
    });
  }, /cannot fit legibly/);
});
