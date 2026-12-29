import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STOP } from "./networkPlaces.constants";
import type { NetworkStop } from "./getNetworkStateFromInput";
import type { ReactNode } from "react";

type Props = { stops: readonly NetworkStop[] };

/**
 * The ground under every stop, out to its widest ring, so that no road shows
 * inside a sign.
 */
export function StopGrounds({ stops }: Readonly<Props>): ReactNode {
  const { ground } = GraphicThemeHooks.useGraphicTokens().color;
  return stops.map(({ id, point, radius, isStart }) => {
    return (
      <circle
        key={id}
        cx={point.x}
        cy={point.y}
        r={isStart ? radius + STOP.ringStep : radius}
        fill={ground}
      />
    );
  });
}
