import { STORMWATER_PLACES } from "../stormwaterPlaces.constants";
import { getDestinationSlot } from "../WaterRoutes/getDestinationSlot";
import { WaterDestinationKey } from "./WaterDestinationKey";
import type { OverflowSide } from "../stormwaterPlaces.constants";
import type { WaterColors } from "../WaterBalance/useWaterColors";
import type { ReactNode } from "react";

type Props = { side: OverflowSide; colors: WaterColors; quietColor: string };

const { left, right, floor } = STORMWATER_PLACES.basin;
/** Under the middle of the basin, between both openings. */
const BASIN_KEY = { x: (left + right) / 2, y: floor + 12 };

/** The key of each destination, where its water ends up on the scene. */
export function SceneKeys({
  side,
  colors,
  quietColor,
}: Readonly<Props>): ReactNode {
  return (["infiltration", "discharge", "detained", "overflow"] as const).map(
    (destination) => {
      const place =
        destination === "detained"
          ? BASIN_KEY
          : getDestinationSlot({ destination, side }).key;
      return (
        <WaterDestinationKey
          key={destination}
          location="physical"
          {...{ ...place, destination, quietColor }}
          color={colors[destination]}
        />
      );
    },
  );
}
