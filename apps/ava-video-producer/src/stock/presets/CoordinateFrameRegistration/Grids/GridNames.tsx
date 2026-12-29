import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { LABEL_ROOMS } from "../labelRooms.constants";
import { LandmarkShape } from "../Marks/LandmarkShape";
import {
  GRID,
  MARK_REACH,
  type GridName,
} from "../registrationPlaces.constants";
import type { Input } from "../CoordinateFrameRegistration.schema";
import type { RegistrationInks } from "../useRegistrationInks";
import type { RegistrationType } from "../useRegistrationType";
import type { ReactNode } from "react";

type Props = {
  grid: GridName;
  frames: Input["frames"];
  inks: RegistrationInks;
  types: RegistrationType;
};

/** From the left edge of a grid to the middle of its sign, and to its name. */
const PLACES = { sign: 14, name: 30 } as const;
/** The height of the middle of the sign, between the name and the unit. */
const SIGN_Y = 137;

/** The name and the unit of a grid, with the mark that stands for it. */
export function GridNames({
  grid,
  frames,
  inks: { ground, source, target },
  types,
}: Readonly<Props>): ReactNode {
  const isSource = grid === "source";
  const left = GRID.left[grid];
  const unit = `${grid}Unit` as const;
  return (
    <g>
      <LandmarkShape
        grid={grid}
        point={{ x: left + PLACES.sign, y: SIGN_Y }}
        reach={MARK_REACH.plain[grid]}
        fill={isSource ? ground : target}
        stroke={isSource ? source : target}
      />
      <RoomyLabel
        {...LABEL_ROOMS.frame}
        x={left + PLACES.name}
        text={frames[grid]}
        type={types.heads}
        fit={{ slotId: `frames.${grid}`, fieldPath: ["frames", grid] }}
      />
      <RoomyLabel
        {...LABEL_ROOMS.unit}
        x={left + PLACES.name}
        text={frames[unit]}
        type={types.units}
        fit={{ slotId: `frames.${unit}`, fieldPath: ["frames", unit] }}
      />
    </g>
  );
}
