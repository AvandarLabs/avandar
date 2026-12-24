import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReferralLaneState } from "../getReferralLaneStateFromFrame";
import type { Input } from "../ReferralReturnAcknowledgement.schema";
import type { ReactNode } from "react";

type Props = {
  referral: Input["referrals"][number];
  index: number;
  isEmphasized: boolean;
  accent: string;
  y: number;
  lane: ReferralLaneState;
};

const NAME = { width: 145, fontSize: 12, maxLines: 3 } as const;

/** A person with their name, wherever they are between the services. */
export function ReferralPerson({
  referral,
  index,
  isEmphasized,
  accent,
  y,
  lane: { personX, isWalking, state },
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-person-id={referral.id} data-x={personX} data-state={state}>
      <PersonGlyph
        x={personX}
        y={y}
        size={32}
        color={isEmphasized ? accent : tokens.color.accentAlt}
        posture={isWalking ? "walking" : "standing"}
      />
      <LabelInRoom
        text={referral.personLabel}
        fit={{
          slotId: `referrals.${index}.personLabel`,
          fieldPath: ["referrals", index, "personLabel"],
        }}
        x={personX + 22}
        y={y - 7}
        bottom={y + 20}
        {...NAME}
      />
    </g>
  );
}
