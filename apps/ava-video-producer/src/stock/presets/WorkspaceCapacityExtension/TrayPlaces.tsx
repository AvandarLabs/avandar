import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PLACES } from "./capacityPlaceHelpers";
import type { CapacityState } from "./useCapacityState";
import type { ReactNode } from "react";

type Props = {
  state: CapacityState;
  /** How many places there were before the choice. */
  numCurrent: number;
  accent: string;
};

/**
 * The least of a new place that is drawn while the edge moves out. It is more
 * than a tray leaves free beside its last place.
 */
const LEAST_WIDTH = 10;

/** Every place of the tray, a new one as far as the edge has uncovered it. */
export function TrayPlaces({
  state: { edgeX, numPlaces },
  numCurrent,
  accent,
}: Readonly<Props>): ReactNode {
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useQuietLineColor({ accent, on: "surface" });
  return (
    <g>
      {Array.from({ length: numPlaces }, (_, index) => {
        const isExtra = index >= numCurrent;
        const x = PLACES.x + index * PLACES.pitch;
        const free = edgeX - PLACES.clearance - x;
        const width = Math.min(PLACES.width, free);
        return width >= LEAST_WIDTH ? (
          <SteadyRect
            key={index}
            data-current-slot={isExtra ? undefined : index}
            data-extra-slot={isExtra ? index - numCurrent : undefined}
            {...{ x, y: PLACES.y, width, height: PLACES.height }}
            rx={scales.corner(7)}
            fill="none"
            {...{ stroke, strokeWidth }}
          />
        ) : null;
      })}
    </g>
  );
}
