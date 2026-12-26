import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { LearnerOrdinal } from "./LearnerOrdinal";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./ClassroomAccessRearrangement.schema";
import type { LearnerPlace } from "./classroomRoutes/getLearnerPlaces";
import type { ReactNode } from "react";

type Props = {
  learner: Input["learners"][number];
  learnerIndex: number;
  place: LearnerPlace;
  type: RoomyType;
  accent: string;
};

/** From the neck to the seat, and the leg down to the footrest. */
const SEATED_BODY = "M0 -8 V7 H12 L17 20";
/** One hand on the rim of the wheel, the other one in front. */
const ARMS = "M-9 4 L0 -3 L10 1";

/** A learner on foot or on wheels, who carries their number of the roster. */
export function ClassroomLearner({
  learner: { id, movementIcon },
  learnerIndex,
  place: { x, y, isMoving },
  type,
  accent,
}: Readonly<Props>): ReactNode {
  const strokeWidth = useCappedStroke("default");
  return (
    <g
      data-classroom-learner={id}
      data-mobility={movementIcon}
      transform={`translate(${x} ${y})`}
    >
      {movementIcon === "walking" ? (
        <PersonGlyph
          x={0}
          y={0}
          size={36}
          posture={isMoving ? "walking" : "standing"}
          color={accent}
        />
      ) : (
        <g
          {...{ strokeWidth, stroke: accent, fill: "none" }}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx={0} cy={-15} r={6} />
          <path d={SEATED_BODY} />
          <path d={ARMS} />
          <circle cx={-3} cy={13} r={11} />
        </g>
      )}
      <LearnerOrdinal {...{ learnerIndex, type }} place={{ x, y }} />
    </g>
  );
}
