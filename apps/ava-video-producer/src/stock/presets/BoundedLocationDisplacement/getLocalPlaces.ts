import {
  getDisplacementCues,
  type DisplacementCues,
} from "./getDisplacementCues";
import { getMapPoint } from "./getMapPoint";
import { getSignRadii } from "./getSignRadii";
import type { Input } from "./BoundedLocationDisplacement.schema";
import type { DisplayPlace } from "./getDisplayPlacesFromLocations";

/** A location on the local map, from its true place to the moved one. */
export type LocalPlace = {
  id: string;
  isMoved: boolean;
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** The size of the sign on the moved place. */
  radius: number;
  cues: DisplacementCues;
};

/** All locations as the local map shows them. */
export function getLocalPlaces({
  locations,
  displayPlaces,
}: Readonly<{
  locations: Input["locations"];
  displayPlaces: readonly DisplayPlace[];
}>): LocalPlace[] {
  const radii = getSignRadii(displayPlaces);
  return locations.map(({ id, x, y, offsetX, offsetY }, index) => {
    const moved = displayPlaces[index];
    return {
      id,
      isMoved: offsetX !== 0 || offsetY !== 0,
      from: getMapPoint({ map: "local", x, y }),
      to: getMapPoint({ map: "local", x: moved.x, y: moved.y }),
      radius: radii[index],
      cues: getDisplacementCues({ index, numLocations: locations.length }),
    };
  });
}
