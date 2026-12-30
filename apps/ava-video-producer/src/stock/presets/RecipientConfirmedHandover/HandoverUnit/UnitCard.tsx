import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { accent: string };

/** The unit's card, under its good's symbol. */
export function UnitCard({ accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyRect
      x={-12}
      y={-14}
      width={24}
      height={28}
      rx={scales.corner(tokens.corner.chip)}
      fill={tokens.color.surface}
      stroke={accent}
      strokeWidth={Math.min(4, scales.stroke(tokens.stroke.outline))}
    />
  );
}
