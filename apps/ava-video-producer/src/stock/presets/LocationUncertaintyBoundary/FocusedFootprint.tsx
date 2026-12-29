import { FootprintCircle } from "./FootprintCircle";
import { getMapPointFromPosition, MAP } from "./getMapPointFromPosition";
import { RadiusLine } from "./RadiusLine";
import type { Input } from "./LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  location: Input["locations"][number];
  progress: number;
  accent: string;
};

/** The explained circle and its radius. */
export function FocusedFootprint(circle: Readonly<Props>): ReactNode {
  const { location, progress } = circle;
  const length = location.radius * MAP.unit * progress;
  const [x, y] = getMapPointFromPosition([location.x, location.y]);
  return (
    <g>
      <FootprintCircle {...circle} isFocused />
      {length === 0 ? undefined : (
        <g data-radius-line={length}>
          <RadiusLine {...{ x, y }} length={-length} />
        </g>
      )}
    </g>
  );
}
