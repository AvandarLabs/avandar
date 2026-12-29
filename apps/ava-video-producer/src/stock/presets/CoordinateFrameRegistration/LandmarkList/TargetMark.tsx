import { LandmarkNumber } from "../Marks/LandmarkNumber";
import { LandmarkShape } from "../Marks/LandmarkShape";
import { useGrowth } from "../Marks/useGrowth";
import { LIST, MARK_REACH } from "../registrationPlaces.constants";
import type { Landmark } from "../getLandmarksFromInput";
import type { RegistrationInks } from "../useRegistrationInks";
import type { ReactNode } from "react";

type Props = {
  landmark: Landmark;
  /** Its middle. */
  x: number;
  frame: number;
  inks: RegistrationInks;
};

/** A landmark's second mark, empty until it is found in the second grid. */
export function TargetMark({
  landmark: { id, index, contact },
  x,
  frame,
  inks: { ground, target, onTarget, quiet },
}: Readonly<Props>): ReactNode {
  const growth = useGrowth({ frame, contact });
  const point = { x, y: LIST.middle.target };
  const reach = MARK_REACH.numbered.target;
  return frame < contact ? (
    <g data-list-waiting={id}>
      <LandmarkShape
        {...{ point, reach }}
        grid="target"
        fill={ground}
        stroke={quiet}
      />
    </g>
  ) : (
    <g data-list-target={id}>
      <LandmarkShape
        {...{ point }}
        grid="target"
        reach={reach * growth}
        fill={target}
        stroke={target}
      />
      <g data-list-target-key={id}>
        <LandmarkNumber
          {...{ index, point }}
          ink={onTarget}
          fill={target}
          slot="listTarget"
        />
      </g>
    </g>
  );
}
