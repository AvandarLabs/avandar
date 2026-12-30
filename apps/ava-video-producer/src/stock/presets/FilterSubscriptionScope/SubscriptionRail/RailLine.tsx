import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { RouteStretch } from "./getRoutePart";
import type { ReactNode } from "react";

type Props = {
  stretches: readonly RouteStretch[];
  color: string;
  strokeWidth: number;
};

/** Straight stretches of the line between the filter and the views. */
export function RailLine({
  stretches,
  color,
  strokeWidth,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return stretches.map(({ from, to }) => {
    return (
      <SteadyShape
        key={`${from.x},${from.y},${to.y === from.y}`}
        shape={{ kind: "line", x1: from.x, y1: from.y, x2: to.x, y2: to.y }}
        profile={sketch.shape}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    );
  });
}
