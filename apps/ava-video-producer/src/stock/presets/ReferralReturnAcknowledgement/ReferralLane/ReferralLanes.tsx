import { REFERRAL_ROOMS } from "../referralRooms.constants";
import { useThemedType } from "../useThemedType";
import { ReferralLane } from "./ReferralLane";
import type { ReferralLaneState } from "../getReferralLaneStateFromFrame";
import type { ReferralRow } from "../getReferralRows";
import type { Input } from "../ReferralReturnAcknowledgement.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  accent: string;
  rows: readonly ReferralRow[];
  lanes: readonly ReferralLaneState[];
  /** How far each referral has appeared, by its place in the list. */
  getOpacity: (index: number) => number;
};

/** All referrals from top to bottom, each appearing after the one before. */
export function ReferralLanes({
  input,
  accent,
  rows,
  lanes,
  getOpacity,
}: Readonly<Props>): ReactNode {
  const nameType = useThemedType({
    step: "3xs",
    rooms: input.referrals.map(({ personLabel }) => {
      return { ...REFERRAL_ROOMS.name, text: personLabel };
    }),
  });
  return (
    <>
      {input.referrals.map((referral, index) => {
        return (
          <g
            key={referral.id}
            data-opening={`referral-${index}`}
            opacity={getOpacity(index)}
          >
            <ReferralLane
              {...{ referral, index, input, accent, nameType }}
              row={rows[index]}
              lane={lanes[index]}
            />
          </g>
        );
      })}
    </>
  );
}
