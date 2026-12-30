import { getBoundsFromEdges } from "./getBoundsFromEdges";
import { getGlyphFromStyle, type SelectedGlyph } from "./getGlyphFromStyle";
import type { TextSegment } from "./getSegmentsFromText";
import type { Result, TextGrapheme, TextStyle } from "./textMetrics.types";

/** Measured glyph and its selected face's scaled vertical geometry. */
export type MeasuredGrapheme = {
  grapheme: TextGrapheme;
  ascender: number;
  descender: number;
  capHeight: number;
};

function _isUnsupported(text: string): boolean {
  return (
    Array.from(text).length !== 1 ||
    /[\p{Mark}\p{Default_Ignorable_Code_Point}\p{Regional_Indicator}\p{Emoji_Modifier}\p{Control}]/u.test(
      text,
    ) ||
    (/\p{Letter}/u.test(text) &&
      !/\p{Script=Latin}/u.test(text) &&
      text !== "µ")
  );
}

type MeasureOptions = {
  segment: Readonly<TextSegment>;
  style: Readonly<TextStyle>;
  x: number;
  hasFollowing: boolean;
};

function _getInkBounds({
  glyph,
  isTab,
  x,
  scale,
}: Readonly<{
  glyph: SelectedGlyph["glyph"];
  isTab: boolean;
  x: number;
  scale: number;
}>) {
  return !isTab && glyph.bounds
    ? getBoundsFromEdges({
        xMin: x + glyph.bounds.xMin * scale,
        xMax: x + glyph.bounds.xMax * scale,
        yMin: -glyph.bounds.yMax * scale,
        yMax: -glyph.bounds.yMin * scale,
      })
    : undefined;
}

function _getMeasurement({
  options,
  selected,
}: Readonly<{
  options: Readonly<MeasureOptions>;
  selected: Readonly<SelectedGlyph>;
}>): Result<MeasuredGrapheme> {
  const { segment, style, x, hasFollowing } = options;
  const { glyph, font, source } = selected;
  const isTab = segment.text === "\t";
  const scale = style.fontSize / font.unitsPerEm;
  const stop = 4 * (glyph.advance * scale + style.tracking);
  if (isTab && (!Number.isFinite(stop) || stop <= 0)) {
    return {
      ok: false,
      issues: [{ reason: "invalid-input", field: "tabStop" }],
    };
  }
  const advance = isTab
    ? (Math.floor(x / stop) + 1) * stop -
      x -
      (hasFollowing ? style.tracking : 0)
    : glyph.advance * scale;
  const inkBounds = _getInkBounds({ glyph, isTab, x, scale });
  return {
    ok: true,
    value: {
      grapheme: {
        ...segment,
        x,
        advance,
        inkBounds,
        glyphId: isTab ? undefined : glyph.glyphId,
        source,
      },
      ascender: font.ascender * scale,
      descender: font.descender * scale,
      capHeight: font.capHeight * scale,
    },
  };
}

/** Measures an intact NFC grapheme with exact pinned source-face geometry. */
export function getMeasuredGraphemeFromSegment(
  options: Readonly<MeasureOptions>,
): Result<MeasuredGrapheme> {
  const { segment, style } = options;
  const isTab = segment.text === "\t";
  const codepoint = (isTab ? " " : segment.text).codePointAt(0)!;
  if (!isTab && _isUnsupported(segment.text)) {
    return {
      ok: false,
      issues: [{ reason: "unsupported-sequence", codepoint }],
    };
  }
  const selected = getGlyphFromStyle({ codepoint, style });
  return selected.ok
    ? _getMeasurement({ options, selected: selected.value })
    : selected;
}
