import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AppointmentGeometry } from "./AppointmentGeometry";
import { PlannerBooking } from "./PlannerBooking";
import { PlannerBookingLabel } from "./PlannerBookingLabel";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";
/** Inputs for ExistingPlannerCommitments. */
type Props = { input: Input; labelsOnly?: boolean };
/** Fixed commitment labels paint above all moving proposal strokes. */
export function ExistingPlannerCommitments({
  input,
  labelsOnly = false,
}: Readonly<Props>): ReactNode {
  const accentAlt = GraphicThemeHooks.useGraphicTokens().color.accentAlt;
  const entries = input.commitments.flatMap((commitment, index) => {
    if (commitment.kind !== "existing") {
      return [];
    }
    const cell = AppointmentGeometry.getCellFromCommitment({
      input,
      commitment,
      agreed: false,
    });
    return [{ commitment, cell, slotId: `commitments.${index}.label` }];
  });
  return (
    <g>
      {entries.map(({ commitment, cell, slotId }) => {
        return labelsOnly ? (
          <PlannerBookingLabel
            key={commitment.id}
            slotId={slotId}
            bookingId={commitment.id}
            {...cell}
            accent={accentAlt}
          />
        ) : (
          <PlannerBooking
            key={commitment.id}
            slotId={slotId}
            commitment={commitment}
            {...cell}
            accent={accentAlt}
            showLabel={false}
          />
        );
      })}
    </g>
  );
}
