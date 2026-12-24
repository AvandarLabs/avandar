import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConsentDesk } from "./ConsentDesk";
import { ConsentSlips } from "./ConsentSlips";
import { getReferralHandsFromInputAndFrame } from "./getReferralHandsFromInputAndFrame";
import { PreparedContacts } from "./PreparedContacts";
import { ReferralPeople } from "./ReferralPeople";
import { SharingHistory } from "./SharingHistory";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./ReferralConsentWithdrawal.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };
/**
 * Destination-specific withdrawal interrupts preparations, preserving history.
 */
export function ReferralConsentWithdrawal({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const hands = getReferralHandsFromInputAndFrame({ input, frame, motion });
  return (
    <g>
      <LabelSlots
        fits={[
          { slotId: "labels.example", fieldPath: ["labels", "example"] },
          {
            slotId: "people.participant",
            fieldPath: ["people", "participant"],
          },
          { slotId: "people.worker", fieldPath: ["people", "worker"] },
        ]}
        labels={[
          [input.labels.example, 48, 38, 864, 18, 1],
          [input.people.participant, 48, 80, 300, 14, 3],
          [input.people.worker, 610, 80, 300, 14, 3],
        ]}
      />
      <ReferralPeople accent={accent} {...hands} />
      <ConsentDesk />
      <ConsentSlips
        frame={frame}
        input={input}
        accent={accent}
        isTurningSlip={hands.isTurningSlip}
      />
      <PreparedContacts frame={frame} input={input} accent={accent} />
      {input.priorRecords.length > 0 ? (
        <SharingHistory input={input} />
      ) : undefined}
    </g>
  );
}
