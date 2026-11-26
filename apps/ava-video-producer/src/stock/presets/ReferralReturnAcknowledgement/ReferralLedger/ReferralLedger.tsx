import { ReferralReturnCheckedLabel } from "../ReferralReturnCheckedLabel";
import { getReferralLedgerLayout } from "./getReferralLedgerLayout";
import type { Input } from "../ReferralReturnAcknowledgement.schema.ts";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Exclusive final states and attendance fractions retain separate meanings. */
export function ReferralLedger(props: Readonly<Props>): ReactNode {
  const presentation = getReferralLedgerLayout(props);

  return (
    <g>
      {presentation.rows.map(({ state, value, label }) => {
        return (
          <g key={state} data-referral-category={state} data-quantity={value}>
            <ReferralReturnCheckedLabel
              slotId={`ledger.${state}.value`}
              text={String(value)}
            />
            <ReferralReturnCheckedLabel
              slotId={`ledger.${state}.label`}
              text={label}
            />
          </g>
        );
      })}
    </g>
  );
}
