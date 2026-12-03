import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RoadCostRow } from "./RoadCostRow";
import type { Input } from "./TravelTimeNetworkFrontier.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/**
 * Authored road identities and minute costs occupy a separate readable rail.
 */
export function NetworkCosts({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  return input.showCosts ? (
    <g>
      {input.roads.map((road, index) => {
        return (
          <RoadCostRow
            key={road.id}
            road={road}
            index={index}
            opacity={motion.ramp(
              frame,
              13 + index * motion.stagger.list,
              motion.hero,
              motion.reveal.easing,
            )}
          />
        );
      })}
    </g>
  ) : undefined;
}
