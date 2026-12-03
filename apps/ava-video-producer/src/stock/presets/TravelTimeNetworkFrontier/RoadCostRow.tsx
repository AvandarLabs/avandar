import { Text } from "../../graphics-common/Text";
import { useStockRawTextSlot } from "../../primitives/useStockRawTextSlot";
import { TravelFrontierCheckedLabel } from "./TravelFrontierCheckedLabel";
import type { Input } from "./TravelTimeNetworkFrontier.schema";
import type { ReactNode } from "react";

type Props = {
  road: Input["roads"][number];
  index: number;
  opacity: number;
};

/** Paints one road identity and minute cost in the bottom cost rail. */
export function RoadCostRow({
  road,
  index,
  opacity,
}: Readonly<Props>): ReactNode {
  const minutesSlot = useStockRawTextSlot(`roads.${index}.minutes`);
  return (
    <g opacity={opacity}>
      <TravelFrontierCheckedLabel slotId={`roads.${index}.id`} text={road.id} />
      <Text
        slotContext={minutesSlot}
        x={238 + (index % 4) * 220}
        y={532 + Math.floor(index / 4) * 32}
        role="data"
        anchor="end"
      >
        {road.minutes}
      </Text>
    </g>
  );
}
