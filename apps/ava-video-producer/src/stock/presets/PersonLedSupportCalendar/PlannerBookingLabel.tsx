import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PlannerCheckedLabel } from "./PlannerCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  bookingId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  accent: string;
  isProposal?: boolean;
  useLiveLabelPosition?: boolean;
};
/**
 * A connected caption keeps a travelling proposal clear of fixed commitments.
 */
export function PlannerBookingLabel({
  slotId,
  bookingId,
  x,
  y,
  width,
  height,
  accent,
  isProposal = false,
  useLiveLabelPosition = false,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g data-booking-label={bookingId}>
      {isProposal ? (
        <g data-proposal-label-connector="">
          <SketchedShape
            shape={{
              kind: "path",
              d: `M${x + width / 2} ${y + height} L224 450 V462 H236`,
            }}
            profile={tokens.sketch.shape}
            fill="none"
            stroke={accent}
            strokeWidth={scales.stroke(tokens.stroke.outline)}
          />
        </g>
      ) : undefined}
      <g>
        <PlannerCheckedLabel
          slotId={slotId}
          x={useLiveLabelPosition ? x + 4 : undefined}
          y={useLiveLabelPosition ? y + 20 : undefined}
        />
      </g>
    </g>
  );
}
