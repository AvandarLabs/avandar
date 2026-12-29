import { getReplacedArm } from "../../../primitives/PersonGlyph/getReplacedArm/getReplacedArm";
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
  const joints = lockerHand && [
    shoulder,
    getElbow({ shoulder, hand: lockerHand }),
    lockerHand,
  ];
  // The hand passes the body on its way with the door, and again when it
  // lets go. On the other side it takes the place of the other arm.
  const replacedArm =
    joints &&
    getReplacedArm({
      joints,
      size: PERSON_SIZE,
      side: "right",
    });
  return (
    <g data-figure="learner">
      <RehearsalPerson
        who="learner"
        x={learnerX}
        color={accent}
        omittedArms={replacedArm}
      />
      {joints ? <LockerArm joints={joints} color={accent} /> : undefined}
    </g>
  );
}
