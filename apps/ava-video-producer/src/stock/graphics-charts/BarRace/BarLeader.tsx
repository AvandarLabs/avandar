import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { BarDrawing } from "./raceGeometry/getRaceDrawing/getRaceDrawing";
import type { ReactNode } from "react";

type Props = {
  barIndex: number;
  leader: BarDrawing["leader"];
  color: string;
  width: number;
};

/** The line from a bar's moving end to its fixed callout. */
export function BarLeader({
  barIndex,
  leader,
  color,
  width,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-bar-leader={barIndex}>
      {leader.map(({ from, to }, piece) => {
        return (
          <SteadyShape
            key={piece}
            shape={{ kind: "line", x1: from.x, y1: from.y, x2: to.x, y2: to.y }}
            profile={sketch.shape}
            stroke={color}
            strokeWidth={width}
          />
        );
      })}
    </g>
  );
}
