import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPolylineUntilShare } from "./getPolylineUntilShare";
import type { ReactNode } from "react";

type Point = { x: number; y: number };

type Props = {
  name: "to-model" | "to-response";
  points: readonly Point[];
  /** How far along the section the pulse has come. */
  progress: number;
  strokeWidth: number;
  accent: string;
};

/** The size of the head that shows where a section leads. */
const HEAD = { length: 5, half: 4 };

/** One section of the route, drawn as far as the pulse has come on it. */
export function PocketRouteSection({
  name,
  points,
  progress,
  strokeWidth,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  if (progress <= 0) {
    return undefined;
  }
  const line = { profile: tokens.sketch.shape, stroke: accent, strokeWidth };
  const trail = getPolylineUntilShare({ points, share: progress });
  const [before, end] = points.slice(-2);
  const back = before.x < end.x ? -HEAD.length : HEAD.length;
  return (
    <g data-pocket-route={name}>
      <SteadyShape
        shape={{
          kind: "path",
          d: trail
            .map(({ x, y }, index) => {
              return `${index === 0 ? "M" : "L"}${x} ${y}`;
            })
            .join(" "),
        }}
        {...line}
      />
      {progress >= 1 ? (
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${end.x + back} ${end.y - HEAD.half} L${end.x} ${end.y} L${end.x + back} ${end.y + HEAD.half}`,
          }}
          {...line}
        />
      ) : undefined}
    </g>
  );
}
