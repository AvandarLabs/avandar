import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { REFERRAL_ROOMS } from "../referralRooms.constants";
import type { ReferralLaneState } from "../getReferralLaneStateFromFrame";
import type { Input } from "../ReferralReturnAcknowledgement.schema";
import type { ThemedType } from "../useThemedType";
import type { LanePaint } from "./useLanePaints";
import type { ReactNode } from "react";

type Props = {
  referral: Input["referrals"][number];
  index: number;
  paint: LanePaint;
  y: number;
  lane: ReferralLaneState;
  nameType: ThemedType;
};

/** A person with their name, wherever they are between the services. */
export function ReferralPerson({
  referral,
  index,
  paint,
  y,
  lane: { personX, isWalking, state },
  nameType,
}: Readonly<Props>): ReactNode {
  return (
    <g data-person-id={referral.id} data-x={personX} data-state={state}>
      <g opacity={paint.opacity}>
        <PersonGlyph
          x={personX}
          y={y}
          size={32}
          color={paint.color}
          posture={isWalking ? "walking" : "standing"}
        />
      </g>
      <LabelInRoom
        text={referral.personLabel}
        fit={{
          slotId: `referrals.${index}.personLabel`,
          fieldPath: ["referrals", index, "personLabel"],
        }}
        x={personX + 22}
        width={REFERRAL_ROOMS.name.width}
        maxLines={REFERRAL_ROOMS.name.maxLines}
        y={y + REFERRAL_ROOMS.name.y + nameType.drop}
        bottom={y + REFERRAL_ROOMS.name.bottom}
        fontSize={nameType.fontSize}
      />
    </g>
  );
}
