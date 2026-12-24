import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { id: string; personX: number; y: number };

/** The referral a person carries, which stays with them at the service. */
export function ReferralSlip({ id, personX, y }: Readonly<Props>): ReactNode {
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
      stroke={tokens.color.accentAlt}
      strokeWidth={Math.min(scales.stroke(tokens.stroke.hairline), 3)}
    />
  );
}
