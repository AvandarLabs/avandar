import { PAYMENT_LAYOUT } from "../BenefitShortfallCorrection.constants";
import { PaymentMark } from "../PaymentMark/PaymentMark";
import type { PaymentUnitState } from "../getPaymentScene";
import type { ReactNode } from "react";

type Props = {
  unit: PaymentUnitState;
  /** The well's place in its payment, from 0. */
  index: number;
  y: number;
  paymentId: string;
  accent: string;
  /** Hides what is still in the envelope. */
  clipPath: string;
};

/** One stated well, the mark that it misses a unit, and the unit itself. */
export function PaymentWell({
  unit: { x, token, isMissing },
  index,
  y,
  paymentId,
  accent,
  clipPath,
}: Readonly<Props>): ReactNode {
  const { wellRadius, tokenRadius } = PAYMENT_LAYOUT;
  return (
    <g>
      <g data-stated-slot={index}>
        <PaymentMark {...{ x, y, accent }} mark="well" r={wellRadius} />
      </g>
      {isMissing ? (
        <g data-unit-kind="gap">
          <PaymentMark {...{ x, y, accent }} mark="missing" r={tokenRadius} />
        </g>
      ) : undefined}
      {token ? (
        <g
          data-unit-kind={token.kind}
          data-unit={index}
          opacity={token.opacity}
          clipPath={clipPath}
        >
          <PaymentMark
            {...{ x, accent, paymentId }}
            y={token.y}
            mark={token.kind}
            r={tokenRadius}
          />
        </g>
      ) : undefined}
    </g>
  );
}
