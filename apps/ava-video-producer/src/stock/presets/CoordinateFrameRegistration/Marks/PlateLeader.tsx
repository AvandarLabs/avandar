import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { PlateSeat } from "./getPlateSeats";
import type { ReactNode } from "react";

type Props = { leader: NonNullable<PlateSeat["leader"]>; color: string };

/** The heaviest line that keeps clear of the marks it runs between. */
const HEAVIEST = 1.5;

/** The short line from a mark to a number that found no room next to it. */
export function PlateLeader({
  leader: [from, to],
  color,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("hairline"), HEAVIEST);
  return (
    <SteadyShape
      data-key-leader=""
      shape={{ kind: "line", x1: from.x, y1: from.y, x2: to.x, y2: to.y }}
      profile={sketch.shape}
      stroke={color}
      strokeWidth={strokeWidth}
    />
  );
}
