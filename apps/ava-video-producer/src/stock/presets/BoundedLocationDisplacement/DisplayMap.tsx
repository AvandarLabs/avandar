import { getDisplacementCues } from "./getDisplacementCues";
import { getMapPoint } from "./getMapPoint";
import { getSignRadii } from "./getSignRadii";
import { GivenSign } from "./GivenSign";
import { MapFrame } from "./MapFrame";
import { PlaceNumber } from "./PlaceNumber";
import { useNumberPlaces } from "./useNumberPlaces";
import type { DisplayPlace } from "./getDisplayPlacesFromLocations";
import type { ReactNode } from "react";

type Props = {
  places: readonly DisplayPlace[];
  frame: number;
  accent: string;
};

/**
 * The map that is given out. It is empty until the first moved place is known,
 * and every sign appears right where it stays.
 */
export function DisplayMap({
  places,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const radii = getSignRadii(places);
  const marks = places.map(({ x, y }, index) => {
    const point = getMapPoint({ map: "display", x, y });
    return { ...point, radius: radii[index] };
  });
  const numbers = useNumberPlaces({ map: "display", points: marks, marks });
  const numLocations = places.length;
  return (
    <g>
      <MapFrame map="display" accent={accent} />
      {places.map(({ id, x, y }, index) => {
        return (
          <GivenSign
            key={id}
            {...{ ...marks[index], frame, accent }}
            cues={getDisplacementCues({ index, numLocations })}
            data-public-position={id}
            data-public-coordinate={`${x},${y}`}
          >
            <PlaceNumber
              {...{ ...numbers[index], index }}
              slotId={`locations.${index}.publicIndex`}
            />
          </GivenSign>
        );
      })}
    </g>
  );
}
