import { FitText } from "../../../primitives/FitText/FitText";
import { ReadinessWorkValue } from "./ReadinessWorkValue";
import { useReadinessRibbonLabelsPresentation } from "./useReadinessRibbonLabelsPresentation";
import type { Input } from "../ReadinessLatch.schema.ts";
import type { ReactNode } from "react";

type Props = {
  index: number;
  isReadyState: boolean;
  participant: Input["participants"][number];
  input: Input;
  state: string;
  horizontal: boolean;
  x: number;
  y: number;
};
const TEXT: {
  fontSize: 12;
  breakLongWords: boolean;
  normalizeWhitespace: boolean;
} = { fontSize: 12 as const, breakLongWords: true, normalizeWhitespace: true };
/** Each branch has separate stable slots for its name, state and quantity. */
export function ReadinessRibbonLabels(props: Readonly<Props>): ReactNode {
  const presentation = useReadinessRibbonLabelsPresentation(props);
  const { index, isReadyState, participant } = props;
  const participantSlot = `participants.${index}`;
  const stateField = isReadyState ? "ready" : "waiting";

  return (
    <g>
      <FitText
        {...TEXT}
        {...presentation.label}
        fit={{
          slotId: `${participantSlot}.label`,
          fieldPath: ["participants", index, "label"],
        }}
      />
      {props.input.showParticipantStates ? (
        <FitText
          {...TEXT}
          {...presentation.status}
          fit={{
            slotId: `${participantSlot}.${stateField}`,
            fieldPath: ["copy", stateField],
          }}
        />
      ) : undefined}
      {props.input.showWorkValues ? (
        <g>
          <ReadinessWorkValue
            index={index}
            workUnits={participant.workUnits}
            value={presentation.value}
          />
          <FitText
            {...TEXT}
            {...presentation.unit}
            fit={{
              slotId: `${participantSlot}.unitLabel`,
              fieldPath: ["unitLabel"],
            }}
          />
        </g>
      ) : undefined}
    </g>
  );
}
