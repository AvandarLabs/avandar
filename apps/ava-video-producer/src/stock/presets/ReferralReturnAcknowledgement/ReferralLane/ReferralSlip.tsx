import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { LanePaint } from "./useLanePaints";
import type { ReactNode } from "react";

type Props = { id: string; personX: number; y: number; paint: LanePaint };

/** The referral a person carries, which stays with them at the service. */
export function ReferralSlip({
  id,
  personX,
  y,
  paint,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyRect
      data-referral-slip={id}
      x={personX - 32}
      y={y - 13}
      width={17}
      height={24}
      rx={scales.corner(2)}
      fill={tokens.color.surface}
      stroke={paint.color}
      strokeOpacity={paint.opacity}
      strokeWidth={Math.min(scales.stroke(tokens.stroke.hairline), 3)}
    />
  );
}
