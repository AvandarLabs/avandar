import { PLOT } from "./kernelPlaces.constants";
import { SourceMark } from "./SourceMark";
import type { Input } from "./KernelDensitySpread.schema";
import type { ReactNode } from "react";

/** The fixed observations, over everything else in the plot. */
export function SourceMarks({
  points,
}: Readonly<Pick<Input, "points">>): ReactNode {
  return (
    <g data-kernel-points={points.length}>
      {points.map(({ id, x, y }) => {
        return (
          <SourceMark
            key={id}
            data-point-position={`${x},${y}`}
            x={PLOT.x + x * PLOT.scale}
            y={PLOT.y + y * PLOT.scale}
          />
        );
      })}
    </g>
  );
}
