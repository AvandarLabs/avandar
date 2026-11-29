import { getIssuesFromTextStyle } from "./getIssuesFromTextStyle";
import type {
  FontGlyphMetrics,
  FontMetricRecord,
} from "./FontMetricRecord.types";
import type { Result, TextFontSource, TextStyle } from "./textMetrics.types";

/** Record identity used by measured runs and exact source-face render spans. */
export function getSourceFromStyle(style: Readonly<TextStyle>): TextFontSource {
  return {
    fontId: style.font.fontId,
    instanceId: style.font.instanceId,
    weight: style.font.weight,
    assetSha256: style.font.assetSha256,
    metricsSha256: style.metricsSha256,
    algorithmVersion: style.font.algorithmVersion,
  };
}

/** Exact selected glyph record for the pure run calculation. */
export type SelectedGlyph = {
  glyph: FontGlyphMetrics;
  font: Readonly<FontMetricRecord>;
  source: TextFontSource;
};

function _getGlyph(
  font: Readonly<FontMetricRecord>,
  codepoint: number,
  figures: TextStyle["figures"],
): FontGlyphMetrics | undefined {
  const variant = font.numericVariants[figures ?? "normal"]?.glyphs[codepoint];
  if (variant || (codepoint >= 48 && codepoint <= 57)) {
    return variant;
  }
  return font.glyphs[codepoint];
}

type FallbackEntry = NonNullable<TextStyle["fallbacks"]>[number];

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
  const fallbackGlyph = _getGlyph(font, codepoint, style.figures);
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
  const glyph = _getGlyph(style.font, codepoint, style.figures);
  if (glyph) {
    return {
      ok: true,
      value: { glyph, font: style.font, source: getSourceFromStyle(style) },
    };
  }
  return _getFallbackGlyph({ codepoint, style });
}
