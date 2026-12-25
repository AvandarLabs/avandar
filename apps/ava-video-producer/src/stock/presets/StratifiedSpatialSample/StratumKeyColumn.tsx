import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { PART_COLUMNS } from "./samplePlaces.constants";
import { StratumSwatch } from "./StratumSwatch";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { PartColumn } from "./getPartColumns";
import type { ReactNode } from "react";

type Props = {
  column: PartColumn;
  index: number;
  accent: string;
  /** The ID of its texture. */
  texture: string;
  types: { name: RoomyType; figure: RoomyType };
  /** Whether the map is divided by now. */
  isDivided: boolean;
};

/** One part by name, with its texture and its sites as soon as it has any. */
export function StratumKeyColumn({
  column: { id, x, numSelected, numEligible, name, figure },
  index,
  accent,
  texture,
  types,
  isDivided,
}: Readonly<Props>): ReactNode {
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const slot = `strata.${index}`;
  const fieldPath = ["strata", index, "label"];
  return (
    <g
      data-stratum={id}
      data-selected={numSelected}
      data-eligible={numEligible}
    >
      <RoomyLabel
        {...name}
        x={x}
        type={types.name}
        fit={{ slotId: `${slot}.label`, fieldPath }}
      />
      {isDivided ? (
        <g>
          <StratumSwatch {...{ x, accent, texture }} {...PART_COLUMNS.swatch} />
          <circle cx={x + 5} cy={143} r={3} fill={quiet} />
          <RoomyLabel
            {...figure}
            x={x + 16}
            type={types.figure}
            fit={{
              slotId: `${slot}.fraction`,
              fieldPath: ["selectedSiteIds"],
            }}
          />
        </g>
      ) : undefined}
    </g>
  );
}
