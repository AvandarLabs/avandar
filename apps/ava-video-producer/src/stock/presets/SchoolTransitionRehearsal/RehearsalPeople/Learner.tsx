import { getReplacedArm } from "../../../primitives/PersonGlyph/getReplacedArm";
import { PERSON_SIZE, SHOULDER_Y } from "../rehearsalLayout.constants";
import { getElbow } from "./getElbow";
import { LockerArm } from "./LockerArm";
import { RehearsalPerson } from "./RehearsalPerson";
import type { RehearsalScene } from "../useRehearsalScene";
import type { ReactNode } from "react";

type Props = Pick<RehearsalScene, "learnerX" | "lockerHand"> & {
  accent: string;
};

/** The learner, who works the locker's door with one arm. */
export function Learner({
  learnerX,
  lockerHand,
  accent,
}: Readonly<Props>): ReactNode {
  const shoulder = { x: learnerX, y: SHOULDER_Y };
  const elbow = lockerHand && getElbow({ shoulder, hand: lockerHand });
  // The hand passes the body on its way with the door.
  const replacedArm =
    elbow &&
    getReplacedArm({
      joints: [shoulder, elbow],
      size: PERSON_SIZE,
      side: "right",
    });
  return (
    <g>
      <RehearsalPerson
        who="learner"
        x={learnerX}
        color={accent}
        omittedArms={replacedArm}
      />
      {lockerHand && elbow ? (
        <LockerArm {...{ shoulder, elbow }} hand={lockerHand} color={accent} />
      ) : undefined}
    </g>
  );
}
