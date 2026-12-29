import { KEY_ROWS } from "./networkPlaces.constants";
import { RoadKeyRow } from "./RoadKeyRow";
import type { NetworkRoad } from "./getNetworkStateFromInput";
import type { RoadLabelPlace } from "./roadLabelPlaceHelpers";
import type { ReactNode } from "react";

type Props = {
  roads: readonly NetworkRoad[];
  places: readonly RoadLabelPlace[];
  accent: string;
};

/** The costs of all roads that only have a letter beside them. */
export function RoadKeyList({
  roads,
  places,
  accent,
}: Readonly<Props>): ReactNode {
  return places
    .flatMap(({ key }, index) => {
      return key === undefined ? [] : [{ letter: key, index }];
    })
    .map(({ letter, index }, step) => {
      const column = Math.floor(step / KEY_ROWS.numRows);
      const row = step % KEY_ROWS.numRows;
      return (
        <RoadKeyRow
          key={roads[index].id}
          {...{ letter, index, accent, road: roads[index] }}
          x={KEY_ROWS.x + column * KEY_ROWS.column}
          y={KEY_ROWS.y + row * KEY_ROWS.pitch}
        />
      );
    });
}
