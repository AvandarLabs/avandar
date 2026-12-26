import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import {
  WATER_DESTINATIONS,
  type WaterDestination,
} from "./waterDestinationKeys";
import type { ReactNode } from "react";

type Props = {
  destination: WaterDestination;
  location: "physical" | "caption";
  x: number;
  y: number;
};
/**
 * Identical visible numbers and colors bind a physical stream to its caption.
 */
export function WaterDestinationKey({
  destination,
  location,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const key = WATER_DESTINATIONS[destination];
  const radius = 8;
  return (
    <g data-water-key={`${location}-${destination}`}>
      <circle
        cx={x}
        cy={y}
        r={radius}
        fill={tokens.color.categorical[key.category]}
      />
      <SceneLabel
        text={String(key.number)}
        fit={{
          slotId: `keys.${location}.${destination}`,
          fieldPath: ["copy", destination],
          container: {
            left: x - radius,
            top: y - radius,
            width: radius * 2,
            height: radius * 2,
            radius,
            stroke: 0,
          },
        }}
        x={x - 4}
        y={y + 4}
        width={10}
        lines={1}
        color={tokens.color.ground}
      />
    </g>
  );
}
