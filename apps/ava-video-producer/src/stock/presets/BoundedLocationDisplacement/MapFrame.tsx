import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { MAP_FRAME } from "./displacementPlaces.constants";
import type { DisplacementMap } from "./getMapPoint";
import type { ReactNode } from "react";

type Props = { map: DisplacementMap; accent: string };

/** The frame of one of the two maps. */
export function MapFrame({ map, accent }: Readonly<Props>): ReactNode {
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = useCappedStroke("hairline");
  return (
    <SteadyRect
      data-map-frame={map}
      x={map === "local" ? MAP_FRAME.localX : MAP_FRAME.displayX}
      y={MAP_FRAME.y}
      width={MAP_FRAME.size}
      height={MAP_FRAME.size}
      fill="none"
      stroke={quiet}
      strokeWidth={strokeWidth}
    />
  );
}
