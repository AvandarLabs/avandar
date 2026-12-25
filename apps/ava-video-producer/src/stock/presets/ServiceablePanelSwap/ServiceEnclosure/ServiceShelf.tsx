import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SERVICE_PART, SERVICE_PLACES } from "../getServiceLayoutFromInput";
import type { ReactNode } from "react";

/** From the place of the removed part to its shelf. */
const GAP = 12;
/** The shelf's upper end, clear of the open latch. */
const TOP = 400;

/** The place for the old part, open on the side it comes from. */
export function ServiceShelf(): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const left = SERVICE_PLACES.removed - GAP;
  const right = SERVICE_PLACES.removed + SERVICE_PART.width + GAP;
  const bottom = SERVICE_PART.floorY + SERVICE_PART.height + GAP;
  return (
    <g data-retained-tray="true">
      <SteadyShape
        shape={{ kind: "path", d: `M${left} ${TOP} V${bottom} H${right}` }}
        profile={sketch.shape}
        stroke={color.highlight}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
