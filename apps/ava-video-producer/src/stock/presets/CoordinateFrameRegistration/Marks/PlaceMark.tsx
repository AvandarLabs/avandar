import { LandmarkShape } from "./LandmarkShape";
import { useGrowth } from "./useGrowth";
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

/**
 * The one mark of a place. In the first grid it stands from the start. In the
 * second one it comes when the first of its landmarks is found.
 */
export function PlaceMark({
  mark: { name, point, reach, landmarks },
  grid,
  frame,
  inks: { ground, source, target },
}: Readonly<Props>): ReactNode {
  const isSource = grid === "source";
  const { contact } = landmarks[0];
  const growth = useGrowth({ frame, contact });
  if (!isSource && frame < contact) {
    return null;
  }
  const stroke = isSource ? source : target;
  return (
    <g {...{ [`data-${grid}-mark`]: name }}>
      <LandmarkShape
        {...{ grid, point, stroke }}
        fill={isSource ? ground : target}
        reach={isSource ? reach : reach * growth}
      />
    </g>
  );
}
