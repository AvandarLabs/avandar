import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { accent: string };

/** The recipient stands between the mat and the basket. */
const MAT = { x: 351, width: 92 } as const;

/** A low mat between the delivery shelf and the open-sided basket. */
export function HandoverFurniture({ accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <>
      <SteadyRect
        data-counting-mat={MAT.x + MAT.width}
        x={MAT.x}
        y={142}
        width={MAT.width}
        height={321}
        rx={scales.corner(tokens.corner.cell)}
        fill={tokens.color.elevated}
      />
      <SteadyRect
        x={520}
        y={142}
        width={150}
        height={321}
        rx={scales.corner(tokens.corner.cell)}
        fill={tokens.color.surface}
      />
      <SteadyShape
        data-handover-rim
        shape={{
          kind: "path",
          d: "M668 150 V461 H522 M668 443 H522 M548 444 V461 M578 444 V461 M608 444 V461 M638 444 V461",
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={accent}
        strokeWidth={Math.min(6, scales.stroke(tokens.stroke.default))}
      />
    </>
  );
}
