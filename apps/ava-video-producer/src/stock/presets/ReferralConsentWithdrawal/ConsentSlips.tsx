import { ConsentSlip } from "./ConsentSlip/ConsentSlip";
import { ConsentTurningHand } from "./ConsentTurningHand";
import type { Input } from "./ReferralConsentWithdrawal.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  accent: string;
  /** Whether the participant's hand is on a slip. */
  isTurningSlip: boolean;
};
/** Destination slips turn individually under the participant's hand. */
export function ConsentSlips({
  frame,
  input,
  accent,
  isTurningSlip,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      {isTurningSlip ? (
        <ConsentTurningHand frame={frame} input={input} accent={accent} />
      ) : undefined}
      {input.permissions.map((permission, index) => {
        return (
          <ConsentSlip
            key={permission.id}
            permission={permission}
            index={index}
            frame={frame}
            input={input}
            accent={accent}
          />
        );
      })}
    </g>
  );
}
