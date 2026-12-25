import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import { getDestinationSlot } from "./getDestinationSlot";
import { OutletWay } from "./OutletWay";
import { WaterDeposit } from "./WaterDeposit";
import { WaterLine } from "./WaterLine";
import type { StormwaterState } from "../useStormwaterState";
import type { ReactNode } from "react";

type Props = {
  destination: "infiltration" | "discharge";
  /** The part of the storm that leaves here, from 0 to 1. */
  share: number;
  state: StormwaterState;
  color: string;
  /** The color of the line and the place that wait for the water. */
  quietColor: string;
};

/**
 * One way out through the floor, from its opening to the place where its
 * water gathers. Without water the way stays quiet and nothing moves on it.
 */
export function WaterOutlet({
  destination,
  share,
  state,
  color,
  quietColor,
}: Readonly<Props>): ReactNode {
  const strokeWidth = useCappedStroke("emphasis");
  const { basin, mouths, slot } = STORMWATER_PLACES;
  // The side of the spill does not matter to the ways through the floor.
  const place = getDestinationSlot({ destination, side: "right" });
  const { startX, direction } = place;
  const x = mouths[destination];
  const y = slot.y + slot.height / 2;
  const points = [
    { x, y: basin.floor },
    { x, y },
    { x: startX, y },
  ];
  const slotLeft = direction > 0 ? startX : startX - slot.width;
  return (
    <>
      <g data-slot={destination}>
        <OutletWay {...{ slotLeft, points }} color={quietColor} />
      </g>
      <WaterDeposit
        {...{ destination, share, color }}
        slot={place}
        progress={state.drained}
      />
      <g data-outlet={destination}>
        <WaterLine
          {...{ points, color, strokeWidth }}
          progress={share > 0 ? state.outlets : 0}
        />
      </g>
    </>
  );
}
