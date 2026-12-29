import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CardFace } from "./CardFace";
import { getNameRoom, NAME_INSET } from "./getNameRoom";
import { PlannerLabel } from "./PlannerLabel";
import type { Input } from "./PersonLedSupportCalendar.schema";
import type { PlannerBox } from "./plannerPlaces";
import type { ReactNode } from "react";

type Props = {
  commitment: Input["commitments"][number];
  index: number;
  box: PlannerBox;
  color: string;
  /** A proposal has a dashed line and no fill. */
  isProposal?: boolean;
};

/** The heaviest line that leaves the card beside it and its own name free. */
const HEAVIEST = 3;

/** A commitment with its name inside, whether it is agreed or proposed. */
export function PlannerCard({
  commitment: { id, kind, label },
  index,
  box,
  color,
  isProposal = false,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const rx = scales.corner(tokens.corner.chip);
  return (
    <g>
      <CardFace {...{ id, box, rx, isProposal }} />
      <SteadyRect
        data-booking={id}
        data-kind={kind}
        {...box}
        rx={rx}
        fill={isProposal ? "none" : tokens.color.elevated}
        stroke={color}
        strokeWidth={Math.min(scales.stroke(tokens.stroke.default), HEAVIEST)}
        strokeDasharray={isProposal ? atomic.dash.notch.join(" ") : undefined}
      />
      <g data-booking-label={id}>
        <PlannerLabel
          {...getNameRoom({ text: label, box })}
          x={box.x + NAME_INSET}
          step="3xs"
          card={isProposal ? "surface" : "elevated"}
          fit={{
            slotId: `commitments.${index}.label`,
            fieldPath: ["commitments", index, "label"],
          }}
        />
      </g>
    </g>
  );
}
