import { getProseFragmentSpans } from "../sentenceLayout";
import { ClassicSentenceSpans } from "./ClassicSentenceSpans";
import { GenericSentenceSpans } from "./GenericSentenceSpans";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ProseMeasurementLedger.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  measured: StockTextLayout;
};

/** Original sentence stays intact while exact authored spans gain guides. */
export function SentenceSpans({
  input,
  frame,
  accent,
  measured,
}: Readonly<Props>): ReactNode {
  const spans = getProseFragmentSpans(input);
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Classic draws one element per character at conservative positions. Curated
     draws measured runs with their own guides. */
  if (measured.profile === "generic") {
    return (
      <GenericSentenceSpans
        input={input}
        frame={frame}
        accent={accent}
        spans={spans}
        measured={measured}
      />
    );
  }
  return (
    <ClassicSentenceSpans
      input={input}
      frame={frame}
      accent={accent}
      spans={spans}
    />
  );
}
