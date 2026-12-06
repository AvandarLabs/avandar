import { ConflictCandidateLabel } from "./ConflictCandidateLabel";
import { ConflictLiteral } from "./ConflictLiteral";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./FieldConflictChoice.schema";
import type { ReactNode } from "react";

type Props = {
  sourceLabel: string;
  sourceIndex: number;
  fieldIndex: number;
  candidateIndex: number;
  container: TextFitContainer;
  value: string;
  labels: Input["labels"];
  x: number;
  top: number;
  isChosen: boolean;
  isResolved: boolean;
  progress: number;
};
/** Result or alternative headings stay attached to the actual source value. */
export function ConflictCandidateCopy(props: Readonly<Props>): ReactNode {
  const { x, top, progress, isResolved } = props;
  const fit = _getValueFit(props);
  const heading = props.isChosen ? "result" : "alternatives";
  return (
    <g>
      {isResolved && progress > 0 ? (
        <g opacity={progress}>
          <ConflictCandidateLabel
            text={props.labels[heading]}
            x={x + 12}
            y={top + 14}
            fit={{
              ...fit,
              slotId: `${fit.slotId}.heading`,
              fieldPath: ["labels", heading],
            }}
          />
        </g>
      ) : undefined}
      <ConflictCandidateLabel
        text={props.sourceLabel}
        x={x + 12}
        y={top + 31}
        fit={{
          ...fit,
          slotId: `${fit.slotId}.source`,
          fieldPath: ["sources", props.sourceIndex, "label"],
        }}
      />
      <ConflictLiteral
        value={props.value}
        x={x + 12}
        y={top + 54}
        fit={{ ...fit, slotId: `${fit.slotId}.value` }}
      />
    </g>
  );
}

function _getValueFit({
  fieldIndex,
  candidateIndex,
  container,
}: Readonly<Props>) {
  return {
    slotId: `fields.${fieldIndex}.candidates.${candidateIndex}`,
    fieldPath: ["fields", fieldIndex, "candidates", candidateIndex, "value"],
    container,
  };
}
