import { CapacitySummary } from "./CapacitySummary";
import { getCapacityFromFloorTiles } from "./getCapacityFromFloorTiles";
import { ShelterCapacityCheckedLabel } from "./ShelterCapacityCheckedLabel";
import { ShelterRoleLegend } from "./ShelterRoleLegend";
import { UsableMeasures } from "./UsableMeasures";
import type { Input } from "./ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Role areas remain visible while usable measures and capacity resolve. */
export function ShelterAccounting({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const { gross } = getCapacityFromFloorTiles(input);
  return (
    <g>
      <ShelterRoleLegend input={input} />
      <g>
        <ShelterCapacityCheckedLabel
          slotId="copy.gross"
          text={input.copy.gross}
        />
        <ShelterCapacityCheckedLabel
          slotId="values.gross"
          text={String(gross)}
        />
      </g>
      <UsableMeasures input={input} frame={frame} />
      <CapacitySummary input={input} frame={frame} />
    </g>
  );
}
