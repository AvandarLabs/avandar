import { getGridMarks } from "./getGridMarks";
import { PlaceMark } from "./PlaceMark";
import { PlaceNumbers } from "./PlaceNumbers";
import { PlateLeader } from "./PlateLeader";
import type { Landmark } from "../getLandmarksFromInput";
import type { GridName } from "../registrationPlaces.constants";
import type { RegistrationInks } from "../useRegistrationInks";
import type { ReactNode } from "react";

type Props = {
  landmarks: readonly Landmark[];
  grid: GridName;
  frame: number;
  inks: RegistrationInks;
};

/**
 * All marks of a grid. None of them ever moves. A mark that comes later is
 * painted under the ones before it, so it never covers what was just found.
 * The lines to numbers run under all marks, and the numbers stand over them.
 */
export function GridMarks({
  landmarks,
  grid,
  frame,
  inks,
}: Readonly<Props>): ReactNode {
  const marks = getGridMarks({ landmarks, grid });
  const isSource = grid === "source";
  return (
    <g>
      {marks.map(({ name, seat, landmarks: [{ contact }] }) => {
        return seat?.leader && (isSource || frame >= contact) ? (
          <PlateLeader
            key={name}
            leader={seat.leader}
            color={isSource ? inks.source : inks.target}
          />
        ) : undefined;
      })}
      {[...marks].reverse().map((mark) => {
        return <PlaceMark key={mark.name} {...{ mark, grid, frame, inks }} />;
      })}
      {marks.map((mark) => {
        return (
          <PlaceNumbers key={mark.name} {...{ mark, grid, frame, inks }} />
        );
      })}
    </g>
  );
}
