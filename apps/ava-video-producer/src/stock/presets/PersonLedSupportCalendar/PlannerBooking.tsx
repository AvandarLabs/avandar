import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PlannerBookingLabel } from "./PlannerBookingLabel";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  commitment: Input["commitments"][number];
  x: number;
  y: number;
  width: number;
  height: number;
  accent: string;
  showLabel?: boolean;
  isProposal?: boolean;
  useLiveLabelPosition?: boolean;
};
/**
 * One actual appointment has an outlined proposal or a filled agreed surface.
 */
export function PlannerBooking(props: Readonly<Props>): ReactNode {
  const { showLabel = true, isProposal = false } = props;
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      <StockRect
        data-booking={props.commitment.id}
        data-kind={props.commitment.kind}
        x={props.x}
        y={props.y}
        width={props.width}
        height={props.height}
        rx={scales.corner(5)}
        fill={isProposal ? "none" : tokens.color.elevated}
        stroke={props.accent}
        strokeWidth={scales.stroke(tokens.stroke.default)}
        strokeDasharray={isProposal ? atomic.dash.notch.join(" ") : undefined}
      />
      {showLabel ? (
        <PlannerBookingLabel
          slotId={props.slotId}
          bookingId={props.commitment.id}
          x={props.x}
          y={props.y}
          width={props.width}
          height={props.height}
          accent={props.accent}
          isProposal={isProposal}
          useLiveLabelPosition={props.useLiveLabelPosition}
        />
      ) : undefined}
    </g>
  );
}
