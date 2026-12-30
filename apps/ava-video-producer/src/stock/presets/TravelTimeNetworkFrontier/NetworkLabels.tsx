import { CenteredLabel } from "./CenteredLabel";
import { NUMBER_BOX } from "./networkPlaces.constants";
import { RoadChip } from "./RoadChip";
import type { NetworkLabelPlaces } from "./getNetworkLabelPlaces";
import type { NetworkState } from "./getNetworkStateFromInput";
import type { ReactNode } from "react";

type Props = {
  state: Pick<NetworkState, "stops" | "roads">;
  places: NetworkLabelPlaces;
  accent: string;
};

/** The cost or the key of every road, and the number of every stop. */
export function NetworkLabels({
  state: { stops, roads },
  places,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {places.roads.map(({ x, y, key }, index) => {
        const { id, minutes } = roads[index];
        return (
          <RoadChip
            key={id}
            {...{ x, y, accent }}
            data-road-cost={key === undefined ? index : undefined}
            data-road-key={key === undefined ? undefined : index}
            text={key ?? String(minutes)}
            fit={{
              slotId: `roads.${index}.minutes`,
              fieldPath: ["roads", index, "minutes"],
            }}
          />
        );
      })}
      {places.stops.map((place, index) => {
        return (
          <CenteredLabel
            key={stops[index].id}
            {...{ ...place, ...NUMBER_BOX }}
            text={String(index + 1)}
            fit={{
              slotId: `nodes.${index}.marker`,
              fieldPath: ["nodes", index, "id"],
            }}
          />
        );
      })}
    </>
  );
}
