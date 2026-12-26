import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SERVICE_CASE, SERVICE_PART } from "../getServiceLayoutFromInput";
import { LATCH_Y } from "../getWorkerFromSteps";
import type { ServiceScene } from "../getServiceSceneFromFrame";
import type { ReactNode } from "react";

type Props = Pick<ServiceScene, "layout" | "latchSlide">;

/** From the middle of the opening to one of its ends. */
const LEAF = SERVICE_PART.width / 2 + SERVICE_CASE.gap;
/** The heaviest edge of a leaf beside an arm that reaches through. */
const HEAVIEST = 2;
/** How thick a leaf is. */
const THICKNESS = 8;

/** Two leaves under the slot, which slide apart to let a part through. */
export function ServiceModuleLatch({
  layout: { slotX },
  latchSlide,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = Math.min(useCappedStroke("default"), HEAVIEST);
  const middle = slotX + SERVICE_PART.width / 2;
  const leaves = {
    left: middle - LEAF - latchSlide,
    right: middle + latchSlide,
  };
  return (
    <g>
      {(["left", "right"] as const).map((side) => {
        return (
          <SteadyRect
            key={side}
            data-service-latch={side}
            x={leaves[side]}
            y={LATCH_Y - THICKNESS / 2}
            width={LEAF}
            height={THICKNESS}
            fill={color.highlight}
            stroke={color.highlight}
            strokeWidth={strokeWidth}
          />
        );
      })}
    </g>
  );
}
