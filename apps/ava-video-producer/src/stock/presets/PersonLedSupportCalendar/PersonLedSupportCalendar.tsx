import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ExistingPlannerCommitments } from "./ExistingPlannerCommitments";
import { getPersonLedSupportCalendarTextSlots } from "./getPersonLedSupportCalendarTextSlots/getPersonLedSupportCalendarTextSlots";
import { PlannerAppointments } from "./PlannerAppointments";
import { PlannerCheckedLabel } from "./PlannerCheckedLabel";
import { PlannerGrid } from "./PlannerGrid";
import { PlannerPeople } from "./PlannerPeople/PlannerPeople";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";
/** Explicit authored scene props. */
export type Props = GraphicProps & { input: Input };
/**
 * PersonLedSupportCalendar renders the supplied quantities and explicit
 * timeline.
 */
export function PersonLedSupportCalendar({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getPersonLedSupportCalendarTextSlots({ input, theme });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <g>
          <PlannerCheckedLabel slotId="people.participant" />
          <PlannerCheckedLabel slotId="people.worker" />
          <PlannerCheckedLabel slotId="copy.goal" />
          <PlannerCheckedLabel slotId="copy.example" />
        </g>
        <PlannerGrid input={input} />
        <PlannerAppointments input={input} frame={frame} accent={accent} />
        <PlannerPeople input={input} frame={frame} accent={accent} />
        <ExistingPlannerCommitments input={input} labelsOnly />
        <g opacity={motion.reveal(frame, 120)}>
          <g>
            <PlannerCheckedLabel slotId="copy.agreement" />
          </g>
        </g>
      </g>
    </StockTextSlotsContext.Provider>
  );
}
