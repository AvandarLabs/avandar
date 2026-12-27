import { AccountRow } from "../AccountTable/AccountRow";
import { getCapacityFromFloorTiles } from "../getCapacityFromFloorTiles";
import { PLAN_COLUMN } from "../shelterPlaces.constants";
import type { ShelterLayout } from "../shelterLayout/shelterLayout.types";
import type { Input } from "../ShelterUsableAreaCapacity.schema";
import type { ReactNode } from "react";

type Props = {
  area: "gross" | "usable";
  input: Input;
  layout: ShelterLayout;
};

/** One area with its name, and its unit if there is room for it. */
export function AreaRow({ area, input, layout }: Readonly<Props>): ReactNode {
  const { copy } = input;
  const { room, hasUnit } = {
    gross: layout.gross,
    usable: { room: layout.usable, hasUnit: true },
  }[area];
  const name = {
    text: copy[area],
    fit: { slotId: `copy.${area}`, fieldPath: ["copy", area] },
  };
  const unit = {
    text: copy.areaUnit,
    fit: { slotId: `copy.areaUnit.${area}`, fieldPath: ["copy", "areaUnit"] },
  };
  return (
    <g data-account={area}>
      <AccountRow
        figure={{
          figure: String(getCapacityFromFloorTiles(input)[area]),
          x: PLAN_COLUMN.x,
          anchor: "start",
          width: PLAN_COLUMN.figureWidth,
          fontSize: layout.figure,
          fit: { slotId: `areaPerTile.${area}`, fieldPath: ["areaPerTile"] },
        }}
        labels={hasUnit ? [name, unit] : [name]}
        words={{ ...layout.planWords, fontSize: layout.words }}
        room={room}
      />
    </g>
  );
}
