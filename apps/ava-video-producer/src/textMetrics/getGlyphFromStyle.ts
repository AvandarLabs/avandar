import { getIssuesFromTextStyle } from "./getIssuesFromTextStyle";
import { getSourceFromStyle } from "./getSourceFromStyle";
import type {
  FontGlyphMetrics,
  FontMetricRecord,
} from "./FontMetricRecord.types";
import type { Result, TextFontSource, TextStyle } from "./textMetrics.types";

/** Exact selected glyph record for the pure run calculation. */
export type SelectedGlyph = {
  glyph: FontGlyphMetrics;
  font: Readonly<FontMetricRecord>;
  source: TextFontSource;
};

type FallbackEntry = NonNullable<TextStyle["fallbacks"]>[number];

function _getGlyph({
  font,
  codepoint,
  figures,
}: Readonly<{
  font: Readonly<FontMetricRecord>;
  codepoint: number;
  figures: TextStyle["figures"];
}>): FontGlyphMetrics | undefined {
  const variant = font.numericVariants[figures ?? "normal"]?.glyphs[codepoint];
  return variant || (codepoint >= 48 && codepoint <= 57)
    ? variant
    : font.glyphs[codepoint];
}

function _isMatchingFallback({ font, binding }: FallbackEntry): boolean {
  return (
    font.role === "symbolFallback" &&
    font.fontId === binding.fallbackFontId &&
    font.instanceId === binding.fallbackInstanceId &&
    font.weight === binding.fallbackWeight &&
    font.assetSha256 === binding.assetSha256
  );
}

function _getFallbackGlyph({
  codepoint,
  style,
}: Readonly<{
  codepoint: number;
  style: Readonly<TextStyle>;
}>): Result<SelectedGlyph> {
  const entry = style.fallbacks?.find(({ binding }) => {
    return (
      binding.codepoint === codepoint &&
      binding.fontId === style.font.fontId &&
      binding.instanceId === style.font.instanceId
    );
  });
  if (!entry) {
    return { ok: false, issues: [{ reason: "missing-glyph", codepoint }] };
  }
  const { binding, font } = entry;
  if (
    getIssuesFromTextStyle({ ...style, font, figures: "normal" }).length ||
    !_isMatchingFallback(entry)
  ) {
    return {
      ok: false,
      issues: [{ reason: "unsupported-instance", codepoint }],
    };
  }
  const fallbackGlyph = _getGlyph({ font, codepoint, figures: style.figures });
  if (!fallbackGlyph) {
    return { ok: false, issues: [{ reason: "missing-glyph", codepoint }] };
  }
  return {
    ok: true,
    value: {
      glyph: fallbackGlyph,
      font,
      source: {
        ...getSourceFromStyle({ ...style, font }),
        metricsSha256: binding.metricsSha256,
      },
    },
  };
}

/** Selects the primary glyph or its exact pinned fallback without OS lookup. */
export function getGlyphFromStyle({
  codepoint,
  style,
}: Readonly<{
  codepoint: number;
  style: Readonly<TextStyle>;
}>): Result<SelectedGlyph> {
  const glyph = _getGlyph({
    font: style.font,
    codepoint,
    figures: style.figures,
  });
  if (glyph) {
    return {
      ok: true,
      value: { glyph, font: style.font, source: getSourceFromStyle(style) },
    };
  }
  return _getFallbackGlyph({ codepoint, style });
}
