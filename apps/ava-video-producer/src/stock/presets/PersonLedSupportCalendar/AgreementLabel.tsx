import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { getNameRoom, NAME_INSET } from "./getNameRoom";
import { PLANNER_CUES } from "./plannerCues";
import { PlannerLabel } from "./PlannerLabel";
import { PlannerPlaces } from "./plannerPlaces";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  commitment: Input["commitments"][number];
  frame: number;
};

/** The agreed words beside the visit, in the free part of its new cell. */
export function AgreementLabel({
  input,
  commitment: { agreedDayId, agreedBandId },
  frame,
}: Readonly<Props>): ReactNode {
  const cell = PlannerPlaces.getCell({
    calendar: input,
    dayId: agreedDayId,
    bandId: agreedBandId,
  });
  const box = PlannerPlaces.getTakenBox({ calendar: input, cell });
  const room = getNameRoom({ text: input.copy.agreement, box });
  return (
    <CueFadeIn
      frame={frame}
      cue={PLANNER_CUES.agreed}
      last={PLANNER_CUES.settled}
      step="press"
      data-agreement
    >
      <PlannerLabel
        {...room}
        x={box.x + box.width - NAME_INSET}
        anchor="end"
        step="3xs"
        card="surface"
        fit={{ slotId: "copy.agreement", fieldPath: ["copy", "agreement"] }}
      />
    </CueFadeIn>
  );
}
