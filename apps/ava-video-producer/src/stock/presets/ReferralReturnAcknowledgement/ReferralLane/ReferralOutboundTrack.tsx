import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REFERRAL_PLACES } from "../getReferralLaneStateFromFrame";
import type { ReactNode } from "react";

type Props = { id: string; y: number };

/** How far the line runs on behind a slip and past a person's feet. */
const REACH = { before: 32, after: 14 };

/**
 * The way out of one referral: a floor from the place its person starts at to
 * the place they are received at. They stand on it at either end, so a row
 * shows where it leads before anybody has moved, quieter than all that moves.
 */
export function ReferralOutboundTrack({ id, y }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const from = REFERRAL_PLACES.clinicX - REACH.before;
  const to = REFERRAL_PLACES.serviceX + REACH.after;
  return (
    <g data-outbound-track={id}>
      <SteadyShape
        shape={{ kind: "path", d: `M${from} ${y} H${to}` }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
        strokeOpacity={tokens.alpha.guide}
        strokeWidth={Math.min(scales.stroke(tokens.stroke.guide), 2)}
      />
    </g>
  );
}
