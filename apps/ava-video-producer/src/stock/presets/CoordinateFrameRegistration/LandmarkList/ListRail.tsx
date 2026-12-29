import { LandmarkNumber } from "../Marks/LandmarkNumber";
import { LandmarkShape } from "../Marks/LandmarkShape";
import { LIST, MARK_REACH } from "../registrationPlaces.constants";
import { RailLine } from "./RailLine";
import { TargetMark } from "./TargetMark";
import type { Landmark } from "../getLandmarksFromInput";
import type { RegistrationInks } from "../useRegistrationInks";
import type { ReactNode } from "react";

type Props = {
  landmark: Landmark;
  /** The middle of both marks. */
  x: number;
  frame: number;
  inks: RegistrationInks;
};

/** The two marks of a landmark, joined, with the number it has in the grids. */
export function ListRail({
  landmark,
  x,
  frame,
  inks,
}: Readonly<Props>): ReactNode {
  const { ground, source, target, quiet } = inks;
  const isFound = frame >= landmark.contact;
  const point = { x, y: LIST.middle.source };
  return (
    <g>
      <RailLine x={x} isLit={isFound} color={isFound ? target : quiet} />
      <LandmarkShape
        grid="source"
        point={point}
        reach={MARK_REACH.numbered.source}
        fill={ground}
        stroke={source}
      />
      <LandmarkNumber
        index={landmark.index}
        point={point}
        ink={source}
        fill={ground}
        slot="number"
      />
      <TargetMark {...{ landmark, x, frame, inks }} />
    </g>
  );
}
