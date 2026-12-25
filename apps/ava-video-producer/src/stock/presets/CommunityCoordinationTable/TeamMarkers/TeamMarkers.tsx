import { propEq } from "@avandar/utils";
import { getMarkerSlot } from "../coordinationPlan/getMarkerSlot";
import { TeamMarker } from "./TeamMarker";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { CoordinationLook } from "../coordinationLook/useCoordinationLook";
import type { CoordinationPose } from "../coordinationMotion/coordinationPose.types";
import type { CoordinationPlan } from "../coordinationPlan/coordinationPlan.types";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  plan: CoordinationPlan;
  pose: CoordinationPose;
  look: CoordinationLook;
};

/**
 * Draws every team's marker on the map. The ones that stay keep their spot and
 * a quiet outline. The one that moves has the clearest outline in the air, and
 * takes on the color of its new place when it lands there.
 */
export function TeamMarkers({
  input: { teams, places, markerStyle },
  plan: { movingIndex, originIndex, targetIndex },
  pose: { state, marker },
  look,
}: Readonly<Props>): ReactNode {
  const { surface, ink, lines } = look;
  const shared = { markerStyle, surface, ink };
  return teams.map(({ id, initialPlaceId }, teamIndex) => {
    if (teamIndex === movingIndex) {
      const placeIndex = state === "agreed" ? targetIndex : originIndex;
      const isCarried = state === "transit";
      return (
        <TeamMarker
          key={id}
          {...{ ...shared, ...marker, teamIndex }}
          teamId={id}
          isMoved={state === "agreed"}
          stroke={isCarried ? look.carried : look.places[placeIndex].standing}
          strokeWidth={isCarried ? lines.carried : lines.marker}
        />
      );
    }
    const placeIndex = places.findIndex(propEq("id", initialPlaceId));
    return (
      <TeamMarker
        key={id}
        {...{ ...shared, teamIndex }}
        {...getMarkerSlot({ place: places[placeIndex], teamIndex })}
        teamId={id}
        isMoved={false}
        stroke={look.places[placeIndex].standing}
        strokeWidth={lines.marker}
      />
    );
  });
}
