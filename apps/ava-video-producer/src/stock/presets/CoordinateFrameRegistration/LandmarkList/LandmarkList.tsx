import { LIST } from "../registrationPlaces.constants";
import { ListPairs } from "./ListPairs";
import { ListRail } from "./ListRail";
import { ListWords } from "./ListWords";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Landmark } from "../getLandmarksFromInput";
import type { RegistrationInks } from "../useRegistrationInks";
import type { ReactNode } from "react";

type Props = {
  landmarks: readonly Landmark[];
  hasPairs: boolean;
  frame: number;
  inks: RegistrationInks;
  type: RoomyType;
};

/** Every landmark by its number: its name, and its place in both grids. */
export function LandmarkList({
  landmarks,
  hasPairs,
  frame,
  inks,
  type,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {landmarks.map((landmark) => {
        const left = LIST.left + landmark.index * LIST.pitch;
        return (
          <g key={landmark.id}>
            <ListWords {...{ landmark, type }} x={left} />
            <ListRail {...{ landmark, frame, inks }} x={left + LIST.mark} />
            {hasPairs ? (
              <ListPairs
                {...{ landmark, left, type }}
                isFound={frame >= landmark.contact}
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
