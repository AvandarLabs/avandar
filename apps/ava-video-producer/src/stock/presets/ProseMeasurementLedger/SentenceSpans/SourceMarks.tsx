import { propEq } from "@avandar/utils";
import { getCueProgress } from "../../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getMarkTiming } from "../ledgerScheduleHelpers";
import { ProseSemanticRoles } from "../ProseSemanticRoles";
import { getProseFragmentSpans, MARK_OFFSET_Y } from "../sentenceLayout";
import { SENTENCE_SPAN_PATTERNS } from "./SentenceSpanPatterns";
import type { SentenceGlyph } from "../getSentenceGlyphsFromInput";
import type { Input } from "../ProseMeasurementLedger.schema";
import type { ProseFragmentSpan } from "../sentenceLayout";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  glyphs: readonly SentenceGlyph[];
};

/** A mark on one line of the sentence. */
type MarkLine = { x: number; y: number; width: number };

/** The lines under the chosen letters of a part, one for each line of text. */
function _getMarkLines({
  span,
  glyphs,
}: Readonly<{
  span: ProseFragmentSpan;
  glyphs: readonly SentenceGlyph[];
}>): MarkLine[] {
  const letters = glyphs.filter(({ start, end, text }) => {
    return start < span.end && end > span.start && text.trim() !== "";
  });
  const heights = [
    ...new Set(
      letters.map(({ y }) => {
        return y;
      }),
    ),
  ];
  return heights.map((y) => {
    const line = letters.filter(propEq("y", y));
    const last = line[line.length - 1];
    const { x } = line[0];
    return { x, y, width: last.x + last.width - x };
  });
}

/** The marks under the parts of the sentence, drawn in reading order. */
export function SourceMarks({
  input,
  frame,
  accent,
  glyphs,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const strokeWidth = useCappedStroke("emphasis");
  return getProseFragmentSpans(input)
    .filter(({ role }) => {
      return ProseSemanticRoles.isValid(role);
    })
    .flatMap((span, index) => {
      const { role } = span;
      const { easing } = motion.travel;
      const timing = getMarkTiming({ index, motion });
      return frame < timing.cue
        ? []
        : _getMarkLines({ span, glyphs }).map(({ x, y, width }) => {
            const drawn = width * getCueProgress({ frame, ...timing, easing });
            return (
              <SteadyShape
                key={`${role}:${y}`}
                data-source-span={role}
                shape={{
                  kind: "path",
                  d: `M${x} ${y + MARK_OFFSET_Y} h${drawn}`,
                }}
                profile={sketch.shape}
                stroke={accent}
                strokeWidth={strokeWidth}
                strokeDasharray={
                  SENTENCE_SPAN_PATTERNS[role] ?? atomic.dash.dotted.join(" ")
                }
              />
            );
          });
    });
}
