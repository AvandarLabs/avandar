import { CURATED_FONT_INSTANCES } from "../../videoTheme/videoFontRegistry/CuratedFontInstances";
import { getBoundsFromEdges } from "../getBoundsFromEdges";
import type { Result, TextBounds, TextRun } from "../textMetrics.types";

/** Source-bound underline paint rectangle in baseline-relative coordinates. */
export type LiteralUnderline = {
  start: number;
  end: number;
  bounds: TextBounds;
};

/**
 * Each marker uses its actual selected source's OpenType post geometry.
 * post.position denotes the TOP, positive upwards. Rectangles paint downwards
 * from -position and cover the glyph advance, excluding between-glyph tracking.
 * No browser decoration, skip-ink behavior, or guessed padding is involved.
 */
export function getLiteralUnderlinesFromRun(
  run: Readonly<TextRun>,
): Result<LiteralUnderline[]> {
  const underlines: LiteralUnderline[] = [];
  for (const glyph of run.graphemes) {
    if (!/\s/u.test(run.originalText.slice(glyph.start, glyph.end))) {
      continue;
    }
    const instance = CURATED_FONT_INSTANCES.find(({ font, ...binding }) => {
      return (
        font.fontId === glyph.source.fontId &&
        font.instanceId === glyph.source.instanceId &&
        font.weight === glyph.source.weight &&
        font.algorithmVersion === glyph.source.algorithmVersion &&
        binding.assetSha256 === glyph.source.assetSha256 &&
        binding.metricsSha256 === glyph.source.metricsSha256
      );
    });
    const metrics = instance?.font.underline;
    if (
      !instance ||
      !metrics ||
      !Number.isFinite(metrics.position) ||
      !Number.isFinite(metrics.thickness) ||
      metrics.thickness <= 0
    ) {
      return {
        ok: false,
        issues: [
          {
            reason: "unsupported-instance",
            field: "underline",
            start: glyph.start,
            end: glyph.end,
            fontId: glyph.source.fontId,
            instanceId: glyph.source.instanceId,
          },
        ],
      };
    }
    const scale = run.fontSize / instance.font.unitsPerEm;
    underlines.push({
      start: glyph.start,
      end: glyph.end,
      bounds: getBoundsFromEdges({
        xMin: glyph.x,
        xMax: glyph.x + glyph.advance,
        yMin: -metrics.position * scale,
        yMax: (-metrics.position + metrics.thickness) * scale,
      }),
    });
  }
  return { ok: true, value: underlines };
}
