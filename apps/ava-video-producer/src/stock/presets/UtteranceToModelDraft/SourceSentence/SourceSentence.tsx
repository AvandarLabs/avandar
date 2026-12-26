import { prop } from "@avandar/utils";
import { getDraftItems } from "../getDraftItems";
import { SetupFadeIn } from "../SetupFadeIn";
import { getSentenceStrip } from "../useSentenceParts";
import { PhraseUnderline } from "./PhraseUnderline";
import { SourceFragmentText } from "./SourceFragmentText";
import type { PlacedPhrasePart } from "../getPhrasePositionsFromSentenceParts";
import type { Input } from "../UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  parts: readonly PlacedPhrasePart[];
  /** The color that hides what moves behind the sentence. */
  cover: string;
};

/** The sentence never changes. Only what becomes a card is underlined. */
export function SourceSentence({
  frame,
  input,
  accent,
  parts,
  cover,
}: Readonly<Props>): ReactNode {
  const strip = getSentenceStrip(parts);
  const mapped = new Set(getDraftItems(input).map(prop("partId")));
  return (
    <g aria-label={input.sentenceParts.map(prop("text")).join("")}>
      <rect data-source-backing="true" {...strip} fill={cover} />
      <SetupFadeIn frame={frame}>
        {parts.map((part, index) => {
          return (
            <g key={part.id} data-source-fragment={part.id}>
              <SourceFragmentText {...{ part, index }} bounds={strip} />
              {mapped.has(part.id) ? (
                <PhraseUnderline {...{ frame, part, accent }} />
              ) : undefined}
            </g>
          );
        })}
      </SetupFadeIn>
    </g>
  );
}
