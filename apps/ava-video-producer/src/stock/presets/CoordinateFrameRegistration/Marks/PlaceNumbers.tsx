import { LandmarkNumber } from "./LandmarkNumber";
import { NumberPlate } from "./NumberPlate";
import { PLATE } from "./plateGeometryHelpers";
import type { Landmark } from "../getLandmarksFromInput";
import type { GridName } from "../registrationPlaces.constants";
import type { RegistrationInks } from "../useRegistrationInks";
import type { GridMark } from "./getGridMarks";
import type { ReactNode } from "react";

type Props = {
  mark: GridMark;
  grid: GridName;
  frame: number;
  inks: RegistrationInks;
};

/** What a landmark in the second grid says about itself: its new place. */
function _getFoundData({ id, at: { target } }: Landmark) {
  return {
    "data-landmark": id,
    "data-target-x": target.x,
    "data-target-y": target.y,
  };
}

/**
 * The number of every landmark at a place, on its mark or beside it. In the
 * second grid each one comes when its landmark is found.
 */
export function PlaceNumbers({
  mark: { point, landmarks, seat },
  grid,
  frame,
  inks,
}: Readonly<Props>): ReactNode {
  const isSource = grid === "source";
  const { ground, source, target, onTarget } = inks;
  const found = landmarks.filter(({ contact }) => {
    return isSource || frame >= contact;
  });
  return (
    <>
      {found.map((landmark, rank) => {
        const { id, index } = landmark;
        return (
          <g
            key={id}
            {...{ [`data-${grid}-key`]: id }}
            {...(isSource
              ? { "data-source-landmark": id }
              : _getFoundData(landmark))}
          >
            {seat ? (
              <NumberPlate
                {...{ index, grid, inks }}
                corner={{
                  x: seat.corner.x + rank * PLATE.width,
                  y: seat.corner.y,
                }}
              />
            ) : (
              <LandmarkNumber
                {...{ index, point }}
                fill={isSource ? ground : target}
                ink={isSource ? source : onTarget}
                slot={isSource ? "sourceKey" : "targetKey"}
              />
            )}
          </g>
        );
      })}
    </>
  );
}
