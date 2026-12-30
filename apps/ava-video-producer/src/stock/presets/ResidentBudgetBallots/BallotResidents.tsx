import { BallotResident } from "./BallotResident/BallotResident";
import type { ResidentPose } from "./ballotScene/getResidentPose";
import type { BallotClipIds } from "./getBallotClipIds";
import type { ReactNode } from "react";

type Props = { residents: readonly ResidentPose[]; clipIds: BallotClipIds };

/** The row of residents, who cast from left to right. */
export function BallotResidents({
  residents,
  clipIds,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {residents.map((pose, index) => {
        return (
          <BallotResident
            key={pose.x}
            pose={pose}
            index={index}
            mouthClipId={pose.isAbstaining ? clipIds.opening : clipIds.slot}
          />
        );
      })}
    </g>
  );
}
