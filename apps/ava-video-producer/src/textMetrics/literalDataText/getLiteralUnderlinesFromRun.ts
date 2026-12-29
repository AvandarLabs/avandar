import { CuratedFontInstances } from "../../videoTheme/videoFontRegistry/CuratedFontInstances";
import { getBoundsFromEdges } from "../getBoundsFromEdges";
import type {
  Result,
  TextBounds,
  TextGrapheme,
  TextRun,
} from "../textMetrics.types";

/** Source-bound underline paint rectangle in baseline-relative coordinates. */
export type LiteralUnderline = {
  start: number;
  end: number;
  bounds: TextBounds;
};

function _findCuratedInstance(glyph: Readonly<TextGrapheme>) {
  return CuratedFontInstances.all.find(({ font, ...binding }) => {
    return (
      font.fontId === glyph.source.fontId &&
      font.instanceId === glyph.source.instanceId &&
      font.weight === glyph.source.weight &&
      font.algorithmVersion === glyph.source.algorithmVersion &&
      binding.assetSha256 === glyph.source.assetSha256 &&
      binding.metricsSha256 === glyph.source.metricsSha256
    );
  });
}

function _getUnderlineForGlyph({
  glyph,
  fontSize,
}: Readonly<{
  glyph: Readonly<TextGrapheme>;
  fontSize: number;
}>): Result<LiteralUnderline> {
  const instance = _findCuratedInstance(glyph);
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
  const scale = fontSize / instance.font.unitsPerEm;
  return {
    ok: true,
    value: {
      start: glyph.start,
      end: glyph.end,
      bounds: getBoundsFromEdges({
        xMin: glyph.x,
        xMax: glyph.x + glyph.advance,
        yMin: -metrics.position * scale,
        yMax: (-metrics.position + metrics.thickness) * scale,
      }),
    },
  };
}

/**
 * Each marker uses its actual selected source's OpenType post geometry.
 * post.position denotes the TOP, positive upwards. Rectangles paint downwards
 * from -position and cover the glyph advance, excluding between-glyph tracking.
 * No browser decoration, skip-ink behavior, or guessed padding is involved.
 */
export function getLiteralUnderlinesFromRun(
  run: Readonly<TextRun>,
): Result<LiteralUnderline[]> {
  return run.graphemes
    .filter((glyph) => {
      return /\s/u.test(run.originalText.slice(glyph.start, glyph.end));
    })
    .reduce<Result<LiteralUnderline[]>>(
      (state, glyph) => {
        if (!state.ok) {
          return state;
        }
        const underline = _getUnderlineForGlyph({
          glyph,
          fontSize: run.fontSize,
        });
        return underline.ok
          ? { ok: true, value: [...state.value, underline.value] }
          : underline;
      },
      { ok: true, value: [] },
    );
}
