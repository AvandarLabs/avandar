import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { getMapBoxFromRect } from "./getMapBoxFromRect";
import { SETBACK_CUES } from "./setbackCues.constants";
import type { Input } from "./ParcelSetbackInset.schema";
import type { ReactNode } from "react";

type Props = {
  structure: Input["structure"];
  placement: Input["placement"];
  frame: number;
  accent: string;
};

/**
 * The building in its place, first as an outline and then solid. Its outline
 * lies inside its box, so that it never looks larger than it is.
 */
export function BuildingOnMap({
  structure: { width, height },
  placement: { parcelId, centerX, centerY },
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const box = getMapBoxFromRect({
    x: centerX - width / 2,
    y: centerY - height / 2,
    width,
    height,
  });
  const strokeWidth = Math.min(
    useCappedStroke("emphasis"),
    box.width / 2,
    box.height / 2,
  );
  const { building, buildingFills, buildingStands } = SETBACK_CUES;
  return (
    <g>
      <CueFadeIn
        {...{ frame, cue: building, last: buildingFills }}
        step="reveal"
      >
        <SteadyRect
          data-structure-outline={parcelId}
          x={box.x + strokeWidth / 2}
          y={box.y + strokeWidth / 2}
          width={box.width - strokeWidth}
          height={box.height - strokeWidth}
          fill="none"
          stroke={accent}
          strokeWidth={strokeWidth}
        />
      </CueFadeIn>
      <CueFadeIn
        {...{ frame, cue: buildingFills, last: buildingStands }}
        step="reveal"
      >
        <rect data-structure-footprint={parcelId} {...box} fill={accent} />
      </CueFadeIn>
    </g>
  );
}
