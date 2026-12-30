import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPaymentScene } from "./getPaymentScene";
import { PaymentLegend } from "./PaymentLegend/PaymentLegend";
import { PaymentPeople } from "./PaymentPeople/PaymentPeople";
import { PaymentRow } from "./PaymentRow/PaymentRow";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./BenefitShortfallCorrection.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * Units land in the wells a statement promised. What is still missing gets
 * marked, and each correction unit clears one mark as it comes in.
 */
export function BenefitShortfallCorrection({
  frame,
  input,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { payments } = input;
  const { rows, totals } = getPaymentScene({ frame, payments, motion });
  return (
    <g>
      <LabelSlots
        fits={[{ slotId: "exampleLabel", fieldPath: ["exampleLabel"] }]}
        labels={[[input.exampleLabel, 48, 38, 864, 18, 1]]}
      />
      <PaymentPeople people={input.people} accent={accent} />
      {rows.map((row, index) => {
        return (
          <PaymentRow
            key={row.payment.id}
            row={row}
            index={index}
            unitLabel={input.unitLabel}
            accent={accent}
            clipId={`${id}-envelope-${index}`}
          />
        );
      })}
      <PaymentLegend
        {...{ totals, accent }}
        labels={input.labels}
        showTotals={input.showTotals}
      />
    </g>
  );
}
