import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { DisplacementFigure } from "./DisplacementFigure";
import { ROWS } from "./displacementPlaces.constants";
import { getComparisonFromDisplacement } from "./getComparisonFromDisplacement";
import { getDisplacementCues } from "./getDisplacementCues";
import { getLocationRooms } from "./getLocationRooms";
import { LocationRow } from "./LocationRow";
import type { Input } from "./BoundedLocationDisplacement.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** Every location with the distance it was moved, against the bound. */
export function LocalRows({
  input: { locations, radiusUnits },
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const comparisons = locations.map(({ offsetX, offsetY }, index) => {
    const y = ROWS.y + index * ROWS.pitch;
    return {
      text: getComparisonFromDisplacement({ offsetX, offsetY, radiusUnits }),
      width: ROWS.detailWidth,
      maxLines: 1,
      y,
      bottom: y + 12,
    };
  });
  const type = useRoomyType({
    step: "3xs",
    rooms: locations.flatMap(({ label }, index) => {
      return Object.values(getLocationRooms({ index, label }));
    }),
  });
  const comparisonType = useRoomyType({ step: "xs", rooms: comparisons });
  const numLocations = locations.length;
  return locations.map((location, index) => {
    const cues = getDisplacementCues({ index, numLocations });
    return (
      <LocationRow
        key={location.id}
        map="local"
        place={location}
        {...{ index, type, cues, frame, accent }}
      >
        <DisplacementFigure
          {...{ index, cues, frame }}
          room={comparisons[index]}
          type={comparisonType}
        />
      </LocationRow>
    );
  });
}
