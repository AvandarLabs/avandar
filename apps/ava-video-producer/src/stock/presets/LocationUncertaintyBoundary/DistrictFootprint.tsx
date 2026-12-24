import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  ANSWER_CELL,
  DISTRICT_ROWS,
  getMapPointFromPosition,
} from "./mapPlaces";
import type { Input } from "./LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";

type Props = {
  district: Input["districts"][number];
  index: number;
  /** Its color, the same on the map and in the lists. */
  color: string;
};

/** A district on the map, with a line to its name in the list. */
export function DistrictFootprint({
  district: { id, polygon },
  index,
  color,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { wash } = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const corners = polygon.map(getMapPointFromPosition);
  const rowY =
    DISTRICT_ROWS.y + index * DISTRICT_ROWS.pitch + ANSWER_CELL.height / 2;
  return (
    <g>
      <path
        data-district={id}
        d={`M${corners.join(" ")}Z`}
        fill={color}
        fillOpacity={wash(tokens.alpha.wash)}
      />
      <SteadyShape
        shape={{ kind: "path", d: `M${corners.join(" ")}Z` }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.inactive}
        strokeWidth={strokeWidth}
      />
      <g data-district-connector={id}>
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${corners[0].join(" ")} L430 ${rowY} H${DISTRICT_ROWS.x - 6}`,
          }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.inactive}
          strokeWidth={strokeWidth}
        />
      </g>
    </g>
  );
}
