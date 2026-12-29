import { EvidenceTravelingCopy } from "./EvidenceTravelingCopy";
import type { Input } from "./LateTypeEvidence.schema";
import type { EvidenceCopy } from "./useEvidenceCopies";
import type { ValueType } from "./useValueType";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  background: string;
  type: ValueType;
  copies: readonly EvidenceCopy[];
};

/** One copy of every value, each from the frame on which it leaves. */
export function EvidenceCopies({
  input: { values, policy },
  copies,
  ...paint
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {copies.map((copy, index) => {
        return paint.frame < copy.from ? undefined : (
          <EvidenceTravelingCopy
            key={`${index}:${values[index]}`}
            {...{ ...paint, copy, index }}
            value={values[index]}
            isWord={index === values.length - 1}
            isWaiting={policy === "hold-for-review"}
          />
        );
      })}
    </g>
  );
}
