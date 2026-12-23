import { FitText } from "../../../primitives/FitText/FitText";
import { getReferralLedgerLayout } from "./getReferralLedgerLayout";
import { ReferralLedgerValue } from "./ReferralLedgerValue";
import type { Input } from "../ReferralReturnAcknowledgement.schema.ts";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
function _getLedgerEnvelopeTexts({
  state,
  total,
}: Readonly<{ state: string; total: number }>): string[] {
  if (state === "referrals") {
    return [String(total)];
  }
  const isFraction = state === "attendance" || state === "returned";
  return Array.from({ length: total + 1 }, (_, count) => {
    return isFraction ? `${count} / ${total}` : String(count);
  });
}

/** Exclusive final states and attendance fractions retain separate meanings. */
export function ReferralLedger(props: Readonly<Props>): ReactNode {
  const presentation = getReferralLedgerLayout(props);

  return (
    <g>
      {presentation.rows.map(({ state, label, value }, index) => {
        return (
          <g key={state} data-referral-category={state} data-quantity={value}>
            <ReferralLedgerValue
              state={state}
              value={value}
              x={45 + index * 150}
              envelopeTexts={_getLedgerEnvelopeTexts({
                state,
                total: props.input.referrals.length,
              })}
            />
            <FitText
              text={label}
              fit={{
                slotId: `ledger.${state}.label`,
                fieldPath: ["copy", state],
              }}
              x={45 + index * 150}
              y={478}
              width={135}
              fontSize={12}
              maxLines={7}
              breakLongWords
              normalizeWhitespace
            />
          </g>
        );
      })}
    </g>
  );
}
