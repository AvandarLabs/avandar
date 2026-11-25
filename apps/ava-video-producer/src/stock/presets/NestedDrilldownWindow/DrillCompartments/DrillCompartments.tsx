import { DrillParentCompartment } from "../DrillParentCompartment";
import { DrillSelectionWindow } from "../DrillSelectionWindow/DrillSelectionWindow";
import { DrillTiming } from "../DrillTiming";
import { DrillContextHeading } from "./DrillContextHeading";
import { DrillDetailHeading } from "./DrillDetailHeading";
import { useDrillCompartmentsPresentation } from "./useDrillCompartmentsPresentation";
import type { Input } from "../NestedDrilldownWindow.schema.ts";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; accent: string };

/** Parent group frames recede into a labeled context strip as details open. */
export function DrillCompartments(props: Readonly<Props>): ReactNode {
  const presentation = useDrillCompartmentsPresentation(props);
  return (
    <g>
      <DrillContextHeading
        frame={presentation.frame}
        input={presentation.input}
      />
      {presentation.groups.map((group, index) => {
        return (
          <DrillParentCompartment
            key={group}
            group={group}
            index={index}
            isSelected={group === props.input.selectionPath[0]}
            retainContext={props.input.retainContext}
            progress={presentation.progress}
            accent={props.accent}
          />
        );
      })}
      {props.frame >= DrillTiming.PARENT_CUE ? (
        <DrillDetailHeading
          text={props.input.labels.detail}
          opacity={presentation.progress}
        />
      ) : undefined}
      <DrillSelectionWindow
        frame={props.frame}
        input={props.input}
        accent={props.accent}
      />
    </g>
  );
}
