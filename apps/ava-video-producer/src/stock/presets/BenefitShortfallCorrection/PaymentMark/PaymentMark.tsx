import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CorrectionHatch } from "./CorrectionHatch";
import { MarkRing } from "./MarkRing";
import type { ReactNode } from "react";

type Props = {
  mark: "well" | "original" | "correction" | "missing";
  x: number;
  y: number;
  r: number;
  accent: string;
  /** The payment a unit belongs to. The key's own marks have none. */
  paymentId?: string;
};

/**
 * One of the four marks a payment is drawn with: a stated well, a unit
 * received first, a correction unit, or a unit that is missing. The key and
 * the payments share them, so each means the same in both.
 */
export function PaymentMark({
  mark,
  accent,
  paymentId,
  ...place
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  if (mark === "well" || mark === "missing") {
    return <MarkRing {...place} isMissing={mark === "missing"} />;
  }
  const isCorrection = mark === "correction";
  return (
    <g>
      <circle
        data-payment-token={paymentId}
        cx={place.x}
        cy={place.y}
        r={place.r}
        fill={isCorrection ? color.accentAlt : accent}
      />
      {isCorrection ? <CorrectionHatch {...place} /> : undefined}
    </g>
  );
}
