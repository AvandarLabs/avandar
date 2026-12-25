import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { PERSON_SIZE, RESIDENT } from "../remedyLayout.constants";
import { ReachingArm } from "./ReachingArm";
import type { RemedyScene } from "../useRemedyScene";
import type { ReactNode } from "react";

type Props = Pick<RemedyScene, "hands"> & { accent: string };

/** The resting arms that arms at work take the place of. */
function _getOmittedArms({
  left,
  right,
}: Readonly<{ left: boolean; right: boolean }>) {
  if (left && right) {
    return "both";
  }
  return left ? "left" : right ? "right" : undefined;
}

/**
 * The resident, who tries the object with one hand, and complains and answers
 * with the other.
 */
export function Resident({ hands, accent }: Readonly<Props>): ReactNode {
  const arm = { shoulder: RESIDENT, color: accent };
  return (
    <g>
      <g data-person="resident">
        <PersonGlyph
          {...RESIDENT}
          size={PERSON_SIZE}
          color={accent}
          omittedArms={_getOmittedArms({
            left: Boolean(hands.complaint ?? hands.answer),
            right: Boolean(hands.try),
          })}
        />
      </g>
      <ReachingArm
        {...arm}
        side="right"
        hand={hands.try?.point}
        data-operation={hands.try?.isSecond ? "retest" : "initial-test"}
        data-actor="participant"
      />
      <ReachingArm
        {...arm}
        side="left"
        hand={hands.complaint}
        data-complaint-hand="participant"
      />
      <ReachingArm
        {...arm}
        side="left"
        hand={hands.answer}
        data-answer-hand="participant"
      />
    </g>
  );
}
