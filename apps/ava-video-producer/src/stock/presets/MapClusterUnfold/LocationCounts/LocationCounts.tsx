import { propEq } from "@avandar/utils";
import { getStationaryCountTexts } from "./getStationaryCountTexts";
import { LocationBadge } from "./LocationBadge";
import { LocationCountsShared } from "./LocationCountsShared/LocationCountsShared";
import { type Props } from "./LocationCountsShared/LocationCountsShared.types";
import type { ReactNode } from "react";
/** Stable groups and stationary coincident members retain derived badges. */
export function LocationCounts({
  input,
  grouping,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {LocationCountsShared.getLocations({ input, grouping })
        .filter((location) => {
          return (
            grouping === 0 ||
            grouping === 1 ||
            (location.hasStationaryMember && location.numMembers > 1)
          );
        })
        .map((location) => {
          const isEndpoint = grouping === 0 || grouping === 1;
          const pointIndex = isEndpoint
            ? input.points.findIndex(propEq("id", location.id))
            : location.stationaryIndex!;
          const phase = isEndpoint
            ? grouping === 0
              ? "source"
              : "cluster"
            : "stationary";
          return (
            <LocationBadge
              key={location.id}
              location={location}
              accent={accent}
              slotId={`locations.${phase}.${pointIndex}`}
              pointIndex={pointIndex}
              envelopeTexts={
                isEndpoint
                  ? undefined
                  : getStationaryCountTexts(input, location)
              }
            />
          );
        })}
    </g>
  );
}
