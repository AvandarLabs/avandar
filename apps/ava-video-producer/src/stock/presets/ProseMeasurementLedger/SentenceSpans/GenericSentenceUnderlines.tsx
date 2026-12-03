import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  SENTENCE_UNDERLINE_OFFSET_Y,
  type ProseFragmentSpan,
} from "../ProseLedgerTextGeometry";
import { SENTENCE_SPAN_PATTERNS } from "./SentenceSpanPatterns";
import type { SentenceGlyph } from "../getSentenceGlyphsFromInput";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  accent: string;
  spans: readonly ProseFragmentSpan[];
  glyphs: readonly SentenceGlyph[];
};

/** Renders span-aligned semantic guide underlines beneath measured glyphs. */
export function GenericSentenceUnderlines({
  frame,
  accent,
  spans,
  glyphs,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <>
      {glyphs.map((glyph, glyphIndex) => {
        const spanIndex = spans.findIndex((span) => {
          return (
            span.role !== "connector" &&
            glyph.start < span.end &&
            glyph.end > span.start
          );
        });
        return spanIndex >= 0 ? (
          <SketchedShape
            key={`${glyph.start}:${glyphIndex}`}
            shape={{
              kind: "path",
              d: `M${glyph.x} ${glyph.y + SENTENCE_UNDERLINE_OFFSET_Y} h${Math.max(2, glyph.width)}`,
            }}
            profile={tokens.sketch.shape}
            data-source-span={spans[spanIndex].role}
            stroke={accent}
            strokeDasharray={
              SENTENCE_SPAN_PATTERNS[spans[spanIndex].role] ??
              atomic.dash.dotted.join(" ")
            }
            opacity={motion.ramp(
              frame,
              13 + spanIndex * motion.scaleStagger(3),
              motion.hero,
            )}
          />
        ) : null;
      })}
    </>
  );
}
