import { STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import type { WaterDestination } from "../WaterBalance/waterDestinations.constants";
import type { DestinationSlot } from "./getDestinationSlot";
import type { ReactNode } from "react";

type Props = {
  destination: Exclude<WaterDestination, "detained">;
  slot: DestinationSlot;
  /** The part of the storm that ends up here, from 0 to 1. */
  share: number;
  /** How much of it is here already. */
  progress: number;
  color: string;
};

/** The first sliver of a deposit, which a tiny amount never grows beyond. */
const LEAST_WIDTH = 2;

/**
 * Water that has arrived. Its width is exactly its part of the storm, on the
 * same scale in all three places. A sliver marks where it starts, so that a
 * tiny amount can still be seen.
 */
export function WaterDeposit({
  destination,
  slot: { startX, direction },
  share,
  progress,
  color,
}: Readonly<Props>): ReactNode {
  const { y, width: fullWidth, height } = STORMWATER_PLACES.slot;
  const width = fullWidth * share * progress;
  const getLeft = (extent: number): number => {
    return direction > 0 ? startX : startX - extent;
  };
  const mark =
    destination === "overflow"
      ? { "data-overflow-pool": "physical" }
      : { "data-water-pool": destination };
  return (
    <g data-deposit={destination}>
      <rect
        {...mark}
        x={getLeft(width)}
        {...{ y, width, height }}
        fill={color}
      />
      {width > 0 ? (
        <rect
          x={getLeft(LEAST_WIDTH)}
          y={y}
          width={LEAST_WIDTH}
          height={height}
          fill={color}
        />
      ) : undefined}
    </g>
  );
}
