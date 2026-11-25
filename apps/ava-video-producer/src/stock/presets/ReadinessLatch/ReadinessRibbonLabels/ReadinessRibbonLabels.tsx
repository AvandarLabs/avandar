import { FitText } from "../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../primitives/useStockWrappedTextSlot";
import { ReadinessRibbonStatusLabel } from "./ReadinessRibbonStatusLabel";
import { ReadinessRibbonUnitLabel } from "./ReadinessRibbonUnitLabel";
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

/** Each branch has separate stable slots for its name, state and quantity. */
export function ReadinessRibbonLabels(props: Readonly<Props>): ReactNode {
  const presentation = useReadinessRibbonLabelsPresentation(props);
  const labelSlot = useStockWrappedTextSlot(
    `participants.${props.index}.label`,
  );

  return (
    <g>
      <FitText
        slotContext={labelSlot}
        fontSize={12}
        breakLongWords
        normalizeWhitespace
        {...presentation.label}
      />
      {props.input.showParticipantStates ? (
        <ReadinessRibbonStatusLabel
          index={props.index}
          isReadyState={props.isReadyState}
          status={presentation.status}
        />
      ) : undefined}
      {props.input.showWorkValues ? (
        <g>
          <ReadinessWorkValue
            index={props.index}
            workUnits={props.participant.workUnits}
            value={presentation.value}
          />
          <ReadinessRibbonUnitLabel
            index={props.index}
            unit={presentation.unit}
          />
        </g>
      ) : undefined}
    </g>
  );
}
