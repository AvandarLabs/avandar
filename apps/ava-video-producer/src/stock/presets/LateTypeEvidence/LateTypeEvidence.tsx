import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EvidenceCells } from "./EvidenceCells";
import { EVIDENCE_CUES } from "./evidenceCues.constants";
import { TypeEvidenceHeadings } from "./TypeEvidenceHeadings/TypeEvidenceHeadings";
import { TypeReviewBracket } from "./TypeReviewBracket";
import { useEvidenceCopies } from "./useEvidenceCopies";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./LateTypeEvidence.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * One late word overturns the guess that a column holds numbers, and every
 * value stays as it was typed. A held import is never shown as completed.
 */
export function LateTypeEvidence({
  input,
  frame,
  accent,
  background,
}: Readonly<Props>): ReactNode {
  const { ground } = GraphicThemeHooks.useGraphicTokens().color;
  const numRows = input.values.length;
  const copies = useEvidenceCopies(numRows);
  const isWidened = input.policy === "widen-to-text";
  const hasLanded = frame >= copies[numRows - 1].landed;
  const decided = isWidened ? "text" : "review";
  return (
    <g
      data-column-type={
        frame < EVIDENCE_CUES.decision ? "provisional" : decided
      }
      data-import-completed={hasLanded && isWidened}
    >
      <EvidenceCells
        {...{ input, frame, accent, copies }}
        background={background ?? ground}
      />
      <TypeReviewBracket {...{ numRows, frame }} />
      <TypeEvidenceHeadings {...{ input, frame }} />
    </g>
  );
}
