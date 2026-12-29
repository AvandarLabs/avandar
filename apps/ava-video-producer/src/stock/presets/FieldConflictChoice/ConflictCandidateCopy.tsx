import { ConflictCandidateLabel } from "./ConflictCandidateLabel";
import { ConflictDecisionLabel } from "./ConflictDecisionLabel";
import { ConflictLiteral } from "./ConflictLiteral";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./FieldConflictChoice.schema";
import type { ReactNode } from "react";

type Props = {
  source: Input["sources"][number] & { index: number };
  fieldIndex: number;
  candidateIndex: number;
  container: TextFitContainer;
  value: string;
  labels: Input["labels"];
  /** What the decision makes of this value. */
  role: "result" | "alternatives";
  /** How visible that is. Undefined when this value is given no role. */
  decided: number | undefined;
};

/** The source and its value, and from the decision on what became of it. */
export function ConflictCandidateCopy({
  source,
  fieldIndex,
  candidateIndex,
  container,
  value,
  labels,
  role,
  decided,
}: Readonly<Props>): ReactNode {
  const { left, top } = container;
  const path = ["fields", fieldIndex, "candidates", candidateIndex];
  const valuePath = [...path, "value"];
  const sourcePath = ["sources", source.index, "label"];
  const slotId = path.join(".");
  const x = left + 12;
  return (
    <g>
      <ConflictDecisionLabel
        text={labels[role]}
        x={x}
        y={top + 14}
        opacity={decided}
        fit={{
          container,
          slotId: `${slotId}.heading`,
          fieldPath: ["labels", role],
        }}
      />
      <ConflictCandidateLabel
        text={source.label}
        x={x}
        y={top + 31}
        fit={{ container, slotId: `${slotId}.source`, fieldPath: sourcePath }}
      />
      <ConflictLiteral
        value={value}
        x={x}
        y={top + 54}
        fit={{ container, slotId: `${slotId}.value`, fieldPath: valuePath }}
      />
    </g>
  );
}
