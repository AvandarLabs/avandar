import { SketchedShape } from "../../../primitives/SketchedShape";
import { SentenceGlyphText } from "./SentenceGlyphText";
import { SENTENCE_SPAN_PATTERNS } from "./SentenceSpanPatterns";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getSentenceGlyphsFromInput } from "../getSentenceGlyphsFromInput";
import type { ProseFragmentSpan } from "../ProseLedgerTextGeometry";
import type { Input } from "../ProseMeasurementLedger.schema";
import type { ReactNode } from "react";

type ParentProps = { input: Input; frame: number; accent: string };

type Props = {
  input: Readonly<ParentProps>["input"];
  frame: Readonly<ParentProps>["frame"];
  accent: Readonly<ParentProps>["accent"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  atomic: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>["atomic"];
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  spans: ProseFragmentSpan[];
  glyph: ReturnType<typeof getSentenceGlyphsFromInput>[number];
};

/** Renders the source glyph in authored paint order. */
export function SourceGlyph({
  input,
  frame,
  accent,
  tokens,
  atomic,
  motion,
  spans,
  glyph,
}: Readonly<Props>): ReactNode {
  const spanIndex = spans.findIndex((span) => {
    return (
      span.role !== "connector" &&
      glyph.start < span.end &&
      glyph.end > span.start
    );
  });
  return (
    <g>
      <SentenceGlyphText tokens={tokens} glyph={glyph} />
      {input.showSourceSpans && spanIndex >= 0 ? (
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${glyph.x} ${glyph.y + 6} h${Math.max(2, glyph.width)}`,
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
      ) : undefined}
    </g>
  );
}
