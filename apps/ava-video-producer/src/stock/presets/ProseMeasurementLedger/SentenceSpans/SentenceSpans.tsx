import { prop } from "@avandar/utils";
import { SetupFadeIn } from "../SetupFadeIn";
import { ClassicSentenceSpans } from "./ClassicSentenceSpans";
import { GenericSentenceSpans } from "./GenericSentenceSpans";
import { SourceMarks } from "./SourceMarks";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { SentenceGlyph } from "../getSentenceGlyphsFromInput";
import type { Input } from "../ProseMeasurementLedger.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  measured: StockTextLayout;
  glyphs: readonly SentenceGlyph[];
};

/** The sentence, which stays whole, and the marks under its parts. */
export function SentenceSpans({
  input,
  frame,
  accent,
  measured,
  glyphs,
}: Readonly<Props>): ReactNode {
  const sentence = input.fragments.map(prop("text")).join("");
  return (
    <>
      <SetupFadeIn
        frame={frame}

        aria-label={sentence}
        data-source-glyph-run="true"
      >
        {
          /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
             Classic draws one element per character at conservative positions.
             Curated draws measured runs. */
          measured.profile === "generic" ? (
            <GenericSentenceSpans {...{ sentence, measured }} />
          ) : (
            <ClassicSentenceSpans glyphs={glyphs} />
          )
        }
      </SetupFadeIn>
      {input.showSourceSpans ? (
        <SourceMarks {...{ input, frame, accent, glyphs }} />
      ) : undefined}
    </>
  );
}
