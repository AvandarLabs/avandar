import { ReferralMessage } from "./ReferralMessage";
import { ReferralOutboundTrack } from "./ReferralOutboundTrack";
import { ReferralPerson } from "./ReferralPerson";
import { ReferralReturnTrack } from "./ReferralReturnTrack";
import { ReferralSlip } from "./ReferralSlip";
import { ReferralStateCaption } from "./ReferralStateCaption";
import { ReferralStateMarker } from "./ReferralStateMarker";
import { useLanePaints } from "./useLanePaints";
import type { ReferralLaneState } from "../getReferralLaneStateFromFrame";
import type { ReferralRow } from "../getReferralRows";
import type { Input } from "../ReferralReturnAcknowledgement.schema";
import type { ThemedType } from "../useThemedType";
import type { ReactNode } from "react";

type Props = {
  referral: Input["referrals"][number];
  index: number;
  input: Input;
  accent: string;
  row: ReferralRow;
  lane: ReferralLaneState;
  /** The size that every name has room for. */
  nameType: ThemedType;
};

/** The center of the state marks, left of everything that travels. */
const MARKER_X = 104;

/**
 * One referral: its person and slip above on their way out, the track and the
 * pocket of its return message below, and its state in the left margin. The
 * state stands beside the row's caption when no ledger explains it.
 */
export function ReferralLane({
  referral,
  index,
  input,
  accent,
  row,
  lane,
  nameType,
}: Readonly<Props>): ReactNode {
  const { showLedger, emphasis, copy } = input;
  const { id } = referral;
  const paints = useLanePaints({ emphasis, accent });
  return (
    <>
      <ReferralOutboundTrack id={id} y={row.floorY} />
      <ReferralReturnTrack id={id} y={row.trackY} />
      <ReferralPerson
        {...{ referral, index, lane, y: row.y, nameType }}
        paint={paints.journey}
      />
      <ReferralSlip
        {...{ id, personX: lane.personX, y: row.y }}
        paint={paints.journey}
      />
      {lane.messageX === undefined ? undefined : (
        <ReferralMessage
          {...{ id, x: lane.messageX, y: row.trackY }}
          paint={paints.message}
        />
      )}
      <ReferralStateMarker
        {...{ accent, state: lane.state, x: MARKER_X }}
        y={showLedger ? row.y : row.captionY - 4}
      />
      {showLedger ? undefined : (
        <ReferralStateCaption
          {...{ referral, index, accent, copy }}
          state={lane.state}
          y={row.captionY}
        />
      )}
    </>
  );
}
