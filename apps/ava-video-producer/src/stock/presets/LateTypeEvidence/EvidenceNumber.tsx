import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getStepCue } from "../../primitives/CueFadeIn/getStepCue/getStepCue";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EVIDENCE_CUES } from "./evidenceCues.constants";
import { COLUMN, getRowTop } from "./evidenceLayout.constants";
import { EvidenceLiteralValue } from "./EvidenceLiteralValue";
import type { ValueType } from "./useValueType";
import type { ReactNode } from "react";

type Props = {
  value: string;
  index: number;
  /** How many values come before the word. */
  numNumbers: number;
  frame: number;
  type: ValueType;
};

/** One of the first values, which all look like numbers. */
export function EvidenceNumber({
  value,
  index,
  numNumbers,
  frame,
  type,
}: Readonly<Props>): ReactNode {
  const { entrance, stagger } = GraphicThemeHooks.useGraphicMotion();
  const cue = getStepCue({
    cue: EVIDENCE_CUES.numbers,
    end: EVIDENCE_CUES.numbersRead,
    index,
    numSteps: numNumbers,
    needed: entrance.duration,
    stagger: stagger.list,
  });
  return (
    <CueFadeIn
      {...{ frame, cue }}
      last={EVIDENCE_CUES.numbersRead}
      step="entrance"
    >
      <EvidenceLiteralValue
        {...{ value, index, type }}
        cell={{ x: COLUMN.source, y: getRowTop(index) }}
      />
    </CueFadeIn>
  );
}
