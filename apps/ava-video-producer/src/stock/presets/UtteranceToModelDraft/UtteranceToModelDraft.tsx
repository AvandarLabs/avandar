import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DraftHeadings } from "./DraftHeadings";
import { DraftModel } from "./DraftModel/DraftModel";
import { DraftReview } from "./DraftReview";
import { getCoverColor } from "./getCoverColor";
import { SourceSentence } from "./SourceSentence/SourceSentence";
import { useSentenceParts } from "./useSentenceParts";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./UtteranceToModelDraft.schema";
import type { ReactNode } from "react";

/** Frame-driven authored mapping and supplied review state. */
export type Props = GraphicProps & { input: Input };

/**
 * The phrases of a sentence become the cards of a model, while the sentence
 * itself stays whole. What a person decided about the draft stands under it.
 */
export function UtteranceToModelDraft({
  frame,
  input,
  accent,
  background,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const parts = useSentenceParts(input);
  const cover = getCoverColor(background ?? color.ground);
  const scene = { frame, input, accent };
  return (
    <g>
      <DraftModel {...{ ...scene, parts }} />
      <DraftHeadings {...{ copy: input.copy, frame, cover }} />
      <SourceSentence {...{ ...scene, parts, cover }} />
      <DraftReview {...scene} />
    </g>
  );
}
