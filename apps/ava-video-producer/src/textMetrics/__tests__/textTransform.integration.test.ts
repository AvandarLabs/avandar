/** Transformed display geometry retains authored grapheme boundaries. */
import assert from "node:assert/strict";
import test from "node:test";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { DEFAULT_VIDEO_THEME_SOURCE } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getTextLayoutFromText } from "../getTextLayoutFromText";
import { getTextRunFromText } from "../getTextRunFromText";
import { getTextPresentationFromRun } from "../theme/getTextPresentationFromRun";
import { getTextStyleFromTypeStyle } from "../theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import type { TextStyle, TextTransform } from "../textMetrics.types";

function _style(textTransform: TextTransform): TextStyle {
  const role = makeResolvedVideoThemeFromSource(DEFAULT_VIDEO_THEME_SOURCE)
    .semantic.text.graphic.body;
  const result = getTextStyleFromTypeStyle({
    role: { ...role, fontId: "figtreeStudio", fontWeight: 700, textTransform },
    sizePx: 26,
    defaultLineHeight: 2,
  });
  assert.ok(result.ok && result.value.profile === "generic");
  return result.value;
}

const TRANSFORM_DISPLAY_CASES = [
  ["none", "e\u0301 ß", "é ß"],
  ["uppercase", "e\u0301 straße ↦12", "É STRASSE ↦12"],
  ["lowercase", "É STRASSE ↦12", "é strasse ↦12"],
  ["capitalize", "élan's STRASSE foo-bar", "Élan's STRASSE Foo-Bar"],
  ["capitalize", "ßeta élan", "ßeta Élan"],
  ["capitalize", "a¼b a²b a½b", "A¼B A²B A½B"],
  [
    "capitalize",
    "foo.bar foo:bar foo’bar foo·bar foo_bar 12abc _foo",
    "Foo.Bar Foo:Bar Foo’bar Foo·bar Foo_bar 12abc _foo",
  ],
] as const;

TRANSFORM_DISPLAY_CASES.forEach(([transform, original, display]) => {
  test(`${transform} measures ${JSON.stringify(original)} as its display sequence`, () => {
    const style = _style(transform);
    const result = getTextRunFromText({ text: original, style });
    const expected = getTextRunFromText({
      text: display,
      style: _style("none"),
    });
    assert.ok(result.ok && expected.ok);
    assert.equal(result.value.text, display);
    assert.equal(result.value.advance, expected.value.advance);
    assert.equal(result.value.originalText, original);
    const presentation = getTextPresentationFromRun({
      style,
      run: result.value,
    });
    assert.ok(presentation.profile === "generic");
    assert.equal(
      presentation.spans
        .map((span) => {
          return span.text;
        })
        .join(""),
      display,
    );
  });
});

test("expanded uppercase glyphs share source offsets without splitting across lines", () => {
  const style = _style("uppercase");
  const result = getTextRunFromText({ text: "e\u0301ß", style });
  assert.ok(result.ok);
  assert.deepEqual(
    result.value.graphemes.map(({ text, start, end }) => {
      return {
        text,
        start,
        end,
      };
    }),
    [
      { text: "É", start: 0, end: 2 },
      { text: "S", start: 2, end: 3 },
      { text: "S", start: 2, end: 3 },
    ],
  );
  const single = getTextRunFromText({ text: "S", style });
  assert.ok(single.ok);
  const layout = getTextLayoutFromText({
    text: "ß",
    style,
    constraints: {
      width: single.value.bounds.width + 1,
      maxLines: 2,
      breakLongWords: true,
    },
  });
  assert.ok(!layout.ok);
  assert.equal(layout.issues[0].reason, "word-overflow");
  assert.equal(layout.issues[0].start, 0);
  assert.equal(layout.issues[0].end, 1);
});

test("presentation rejects a run measured with a different transform", () => {
  const result = getTextRunFromText({ text: "ABC", style: _style("none") });
  assert.ok(result.ok);
  assert.throws(() => {
    return getTextPresentationFromRun({
      style: _style("uppercase"),
      run: result.value,
    });
  }, /does not match/);
});

test("transform precedes whitespace normalization and wrapped lines keep authored offsets", () => {
  const style = _style("uppercase");
  const result = getTextLayoutFromText({
    text: "  e\u0301ß   a ",
    style,
    constraints: { width: 1000, maxLines: 1, normalizeWhitespace: true },
  });
  assert.ok(result.ok);
  assert.equal(result.value.lines[0].text, "ÉSS A");
  assert.deepEqual(
    result.value.lines[0].run.graphemes.map(({ start, end }) => {
      return [start, end];
    }),
    [
      [2, 4],
      [4, 5],
      [4, 5],
      [5, 8],
      [8, 9],
    ],
  );
});

test("successful expanded-token wrapping keeps complete source groups on each line", () => {
  const style = _style("uppercase");
  const group = getTextRunFromText({ text: "ß", style });
  assert.ok(group.ok);
  const result = getTextLayoutFromText({
    text: "ßß",
    style,
    constraints: {
      width: group.value.bounds.width + 1,
      maxLines: 2,
      breakLongWords: true,
    },
  });
  assert.ok(result.ok);
  assert.deepEqual(
    result.value.lines.map((line) => {
      return [line.text, line.start, line.end];
    }),
    [
      ["SS", 0, 1],
      ["SS", 1, 2],
    ],
  );
});

test("unresolved marks introduced by lowercase remain explicit coverage failures", () => {
  const result = getTextRunFromText({ text: "İ", style: _style("lowercase") });
  assert.ok(!result.ok);
  assert.equal(result.issues[0].reason, "unsupported-sequence");
  assert.equal(result.issues[0].start, 0);
  assert.equal(result.issues[0].end, 1);
});
