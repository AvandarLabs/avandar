import { ReferralMessage } from "./ReferralMessage";
import { ReferralPerson } from "./ReferralPerson";
import { ReferralReturnTrack } from "./ReferralReturnTrack";
import { ReferralSlip } from "./ReferralSlip";
import { ReferralStateCaption } from "./ReferralStateCaption";
import { ReferralStateMarker } from "./ReferralStateMarker";
import type { ReferralLaneState } from "../getReferralLaneStateFromFrame";
import type { ReferralRow } from "../getReferralRows";
import type { Input } from "../ReferralReturnAcknowledgement.schema";
import type { ReactNode } from "react";

type Props = {
  referral: Input["referrals"][number];
  index: number;
  input: Input;
  accent: string;
  row: ReferralRow;
  lane: ReferralLaneState;
};

/** The center of the state marks, left of everything that travels. */
const MARKER_X = 104;

/**
 * One referral: its person and slip above, the track and the pocket of its
 * return message below, and its state in the left margin. The state stands
 * beside the row's caption when there is no ledger to explain it.
 */
export function ReferralLane({
  referral,
  index,
  input,
  accent,
  row,
  lane,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <ReferralReturnTrack id={referral.id} y={row.trackY} />
      <ReferralPerson
        {...{ referral, index, accent, lane, y: row.y }}
        isEmphasized={input.emphasis === "person-journey"}
      />
      <ReferralSlip id={referral.id} personX={lane.personX} y={row.y} />
      {lane.messageX === undefined ? undefined : (
        <ReferralMessage
          id={referral.id}
          x={lane.messageX}
          y={row.trackY}
          isEmphasized={input.emphasis === "return-message"}
          accent={accent}
        />
      )}
      <ReferralStateMarker
        state={lane.state}
        x={MARKER_X}
        y={input.showLedger ? row.y : row.captionY - 4}
        accent={accent}
      />
      {input.showLedger ? undefined : (
        <ReferralStateCaption
          {...{ referral, index, accent, copy: input.copy }}
          state={lane.state}
          y={row.captionY}
        />
      )}
    </>
  );
}
