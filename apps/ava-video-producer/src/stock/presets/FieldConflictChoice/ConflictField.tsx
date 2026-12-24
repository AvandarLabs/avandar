import { getForwardProgress } from "../../primitives/getForwardProgress/getForwardProgress";
import { getLandingEasingFromCurve } from "../../primitives/getLandingEasingFromCurve/getLandingEasingFromCurve";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConflictChoiceMark } from "./ConflictChoiceMark/ConflictChoiceMark";
import { ConflictFieldHeading } from "./ConflictFieldHeading";
import { ConflictRowCards } from "./ConflictRowCards";
import { useConflictOpacity } from "./useConflictOpacity";
import type { Input } from "./FieldConflictChoice.schema";
import type { ConflictLane } from "./getConflictCandidateStateFromField";
import type { ConflictRowSchedule } from "./getConflictScheduleFromMotion";
import type { ReactNode } from "react";

type Props = {
  id: string;
  frame: number;
  accent: string;
  input: Input;
  index: number;
  schedule: ConflictRowSchedule;
};

/** From one row to the next. */
const ROW_HEIGHT = 122;

/** One field: its name, a card for each source and the mark of its decision. */
export function ConflictField({
  id,
  frame,
  accent,
  input,
  index,
  schedule,
}: Readonly<Props>): ReactNode {
  const { travel } = GraphicThemeHooks.useGraphicMotion();
  const getOpacity = useConflictOpacity(frame);
  const field = input.fields[index];
  const lane: ConflictLane = {
    field,
    input,
    y: 106 + index * ROW_HEIGHT,
    decided: getOpacity(schedule.deciding),
    moved: getForwardProgress({
      frame,
      ...schedule.sliding,
      easing: getLandingEasingFromCurve(travel.easing),
    }),
  };
  return (
    <g opacity={getOpacity(schedule.entering)}>
      <ConflictFieldHeading lane={lane} fieldIndex={index} />
      <ConflictRowCards
        id={id}
        lane={lane}
        fieldIndex={index}
        accent={accent}
      />
      <ConflictChoiceMark lane={lane} accent={accent} />
    </g>
  );
}
