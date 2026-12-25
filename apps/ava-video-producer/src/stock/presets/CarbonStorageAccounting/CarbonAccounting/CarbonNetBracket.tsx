import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARBON_PLACES } from "../carbonPlaces.constants";
import type { ReactNode } from "react";

const { account, net } = CARBON_PLACES;
const MARGIN = 10;

/** The bracket around the whole subtraction, down to under its last line. */
export function CarbonNetBracket({
  bottom,
}: Readonly<{ bottom: number }>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const [left, right] = [
    account.x - MARGIN,
    account.x + account.width + MARGIN,
  ];
  const top = net.y - 2 * MARGIN;
  return (
    <g data-net-bracket>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${left} ${top} V${bottom + MARGIN} H${right} V${top}`,
        }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
