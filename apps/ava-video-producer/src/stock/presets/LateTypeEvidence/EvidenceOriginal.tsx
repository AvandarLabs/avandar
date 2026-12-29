import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EVIDENCE_CUES } from "./evidenceCues.constants";
import { EvidenceNumber } from "./EvidenceNumber";
import { EvidenceWord } from "./EvidenceWord";
import type { Input } from "./LateTypeEvidence.schema";
import type { EvidenceCopy } from "./useEvidenceCopies";
import type { ValueType } from "./useValueType";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  frame: number;
  type: ValueType;
  copy: EvidenceCopy;
};

/**
 * A value where it was typed. It stays there, or if originals are hidden,
 * leaves once its copy lies readable in the result.
 */
export function EvidenceOriginal({
  input: { values, showOriginalStrings },
  index,
  frame,
  type,
  copy: { landed },
}: Readonly<Props>): ReactNode {
  const { exit } = GraphicThemeHooks.useGraphicMotion();
  const left = showOriginalStrings
    ? 0
    : getSteadyProgress({
        frame,
        from: landed,
        to: Math.min(landed + exit.duration, EVIDENCE_CUES.rest),
        easing: exit.easing,
      });
  const value = values[index];
  const numNumbers = values.length - 1;
  const isWord = index === numNumbers;
  if (left === 1 || (isWord && frame < EVIDENCE_CUES.word)) {
    return null;
  }
  return (
    <g
      data-source-value={value}
      data-original-value={showOriginalStrings ? value : undefined}
      opacity={1 - left}
    >
      {isWord ? (
        <EvidenceWord {...{ value, index, frame, type }} />
      ) : (
        <EvidenceNumber {...{ value, index, numNumbers, frame, type }} />
      )}
    </g>
  );
}
