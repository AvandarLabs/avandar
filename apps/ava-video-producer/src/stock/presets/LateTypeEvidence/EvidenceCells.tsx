import { EvidenceCopies } from "./EvidenceCopies";
import { EvidenceOriginal } from "./EvidenceOriginal";
import { EvidenceSlots } from "./EvidenceSlots";
import { useValueType } from "./useValueType";
import { WaitingPanel } from "./WaitingPanel";
import type { Input } from "./LateTypeEvidence.schema";
import type { EvidenceCopy } from "./useEvidenceCopies";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  background: string;
  copies: readonly EvidenceCopy[];
};

/** Both columns: the values as they were typed, and a copy of each. */
export function EvidenceCells({
  input,
  frame,
  accent,
  background,
  copies,
}: Readonly<Props>): ReactNode {
  const { values, policy } = input;
  const type = useValueType(values);
  return (
    <g>
      <EvidenceSlots numRows={values.length} background={background} />
      {policy === "hold-for-review" ? (
        <WaitingPanel numRows={values.length} {...{ frame, accent }} />
      ) : undefined}
      {values.map((value, index) => {
        return (
          <EvidenceOriginal
            key={`${index}:${value}`}
            {...{ input, index, frame, type }}
            copy={copies[index]}
          />
        );
      })}
      <EvidenceCopies {...{ input, frame, accent, background, type, copies }} />
    </g>
  );
}
