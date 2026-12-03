import { prop } from "@avandar/utils";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getSentenceGlyphsFromInput } from "../getSentenceGlyphsFromInput";
import { SourceGlyph } from "./SourceGlyph";
import type { ProseFragmentSpan } from "../ProseLedgerTextGeometry";
import type { Input } from "../ProseMeasurementLedger.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  spans: ProseFragmentSpan[];
};

/** Renders the Classic per-glyph source sentence run unchanged. */
export function ClassicSentenceSpans({
  input,
  frame,
  accent,
  spans,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g
      aria-label={input.fragments.map(prop("text")).join("")}
      data-source-glyph-run
    >
      {getSentenceGlyphsFromInput(input).map((glyph) => {
        return (
          <SourceGlyph
            key={glyph.start}
            input={input}
            frame={frame}
            accent={accent}
            tokens={tokens}
            atomic={theme.atomic}
            motion={motion}
            spans={spans}
            glyph={glyph}
          />
        );
      })}
    </g>
  );
}
