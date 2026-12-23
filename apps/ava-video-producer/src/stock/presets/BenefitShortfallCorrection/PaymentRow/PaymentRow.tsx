import { PAYMENT_LAYOUT } from "../BenefitShortfallCorrection.constants";
import { CorrectionEnvelope } from "./CorrectionEnvelope";
import { CorrectionHand } from "./CorrectionHand";
import { GapBrace } from "./GapBrace";
import { PaymentCaption } from "./PaymentCaption";
import { PaymentTray } from "./PaymentTray";
import { PaymentWell } from "./PaymentWell";
import type { PaymentRowState } from "../getPaymentScene";
import type { ReactNode } from "react";

type Props = {
  row: PaymentRowState;
  index: number;
  unitLabel: string;
  accent: string;
  /** Names the edge that hides what is still in the envelope. */
  clipId: string;
};

/**
 * One payment: its caption, its wells, its units and its own envelope. The
 * hand is behind the units, so it never covers the one it brings.
 */
export function PaymentRow({
  row,
  index,
  unitLabel,
  accent,
  clipId,
}: Readonly<Props>): ReactNode {
  const { payment, y, units, hand } = row;
  const clipPath = `url(#${clipId})`;
  const { receivedUnits, correctionUnits } = payment;
  const corrected = units.slice(receivedUnits, receivedUnits + correctionUnits);
  return (
    <g data-payment={payment.id}>
      <PaymentCaption {...{ payment, index, unitLabel, y }} />
      <PaymentTray numWells={units.length} y={y} />
      <CorrectionEnvelope units={corrected} y={y} />
      <GapBrace units={units} y={y} />
      <clipPath id={clipId}>
        <rect
          x={0}
          y={0}
          width={960}
          height={y + PAYMENT_LAYOUT.envelope.top}
        />
      </clipPath>
      {hand ? (
        <g data-correction-hand={payment.id} clipPath={clipPath}>
          <CorrectionHand {...hand} />
        </g>
      ) : undefined}
      {units.map((unit, unitIndex) => {
        return (
          <PaymentWell
            key={unitIndex}
            {...{ unit, y, accent, clipPath }}
            index={unitIndex}
            paymentId={payment.id}
          />
        );
      })}
    </g>
  );
}
