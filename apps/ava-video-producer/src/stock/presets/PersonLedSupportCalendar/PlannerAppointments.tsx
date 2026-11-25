import { propEq } from "@avandar/utils";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AppointmentGeometry } from "./AppointmentGeometry";
import { ExistingPlannerCommitments } from "./ExistingPlannerCommitments";
import { PlannerBooking } from "./PlannerBooking";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };
/** Existing commitments stay readable beneath the single outlined proposal. */
export function PlannerAppointments({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const appointment = AppointmentGeometry.fromInput({ input, frame, motion });
  const supportIndex = input.commitments.findIndex(propEq("kind", "support"));
  const isProposal = frame < 100;
  const supportSlotId = isProposal
    ? `commitments.${supportIndex}.proposalLabel`
    : `commitments.${supportIndex}.label`;
  return (
    <g>
      <ExistingPlannerCommitments input={input} />
      {input.showOriginalAppointment && frame >= 52 ? (
        <StockRect
          data-proposal-ghost={appointment.commitment.id}
          x={appointment.initial.x}
          y={appointment.initial.y}
          width={appointment.initial.width}
          height={appointment.initial.height}
          fill="none"
          stroke={tokens.color.highlight}
          strokeDasharray={tokens.dash.pending.join(" ")}
        />
      ) : undefined}
      <PlannerBooking
        slotId={supportSlotId}
        commitment={appointment.commitment}
        x={appointment.x}
        y={appointment.y}
        width={appointment.width}
        height={appointment.height}
        accent={accent}
        isProposal={isProposal}
        useLiveLabelPosition={!isProposal}
      />
    </g>
  );
}
