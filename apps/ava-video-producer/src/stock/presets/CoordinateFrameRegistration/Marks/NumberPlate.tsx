import { LandmarkNumber } from "./LandmarkNumber";
import { PLATE } from "./plateGeometryHelpers";
import type { GridName, Point } from "../registrationPlaces.constants";
import type { RegistrationInks } from "../useRegistrationInks";
import type { ReactNode } from "react";

type Props = {
  /** The place of its landmark in the input, from 0. */
  index: number;
  grid: GridName;
  /** Its upper left corner. */
  corner: Point;
  inks: RegistrationInks;
};

/** A number beside its mark, on a ground that no line runs through. */
export function NumberPlate({
  index,
  grid,
  corner: { x, y },
  inks: { ground, source, targetText },
}: Readonly<Props>): ReactNode {
  const { width, height } = PLATE;
  const isSource = grid === "source";
  return (
    <g>
      <rect data-key-plate="" {...{ x, y, width, height }} fill={ground} />
      <LandmarkNumber
        index={index}
        point={{ x: x + width / 2, y: y + height / 2 }}
        ink={isSource ? source : targetText}
        fill={ground}
        slot={isSource ? "sourceKey" : "targetKey"}
      />
    </g>
  );
}
