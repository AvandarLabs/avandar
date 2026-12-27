import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { StagePoint } from "../coordinationPlan/coordinationPlan.types";
import type { ReactNode } from "react";

type Props = StagePoint & { look: CoordinationLook };

/**
 * A small empty marker over the line it was lifted from. It says that a team
 * is on its way, in a color that belongs to no place.
 */
export function TransitSign({ x, y, look }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const marker = `M${x - 4} ${y - 8} H${x + 4} V${y + 2} H${x - 4} Z`;
  return (
    <SteadyShape
      data-transit-sign
      shape={{ kind: "path", d: `${marker} M${x - 7} ${y + 7} H${x + 7}` }}
      profile={sketch.shape}
      fill="none"
      stroke={look.sign}
      strokeWidth={look.lines.thin}
    />
  );
}
