import { useLabelInRoom } from "../../../primitives/LabelInRoom/useLabelInRoom";
import type { StockTextLayout } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../BenefitShortfallCorrection.schema";
import type { PaymentTotals } from "../getPaymentScene";

type Quantity = keyof PaymentTotals;

/** The left of each entry of the key. */
export const KEY_X: Readonly<Record<Quantity, number>> = {
  /** The stated amount. */
  stated: 48,
  /** What was received first. */
  received: 272,
  /** What the correction brings. */
  correction: 496,
  /** What is still missing. */
  unresolved: 720,
};
/** From the left of an entry to its words. */
export const KEY_INDENT = 30;
/** The first baseline of every label in the key. */
export const KEY_LABEL_Y = 142;
/** Labels end over the amounts, which have room for their figures below. */
const LABEL_BOTTOM = 178;

function useQuantityLabel({
  quantity,
  text,
}: Readonly<{ quantity: Quantity; text: string }>):
  | StockTextLayout
  | undefined {
  return useLabelInRoom({
    text,
    x: KEY_X[quantity] + KEY_INDENT,
    y: KEY_LABEL_Y,
    width: 190,
    fontSize: 12,
    maxLines: 3,
    bottom: LABEL_BOTTOM,
    fit: { slotId: `labels.${quantity}`, fieldPath: ["labels", quantity] },
  });
}

/**
 * Measures the four labels of the key together, so `PaymentLegend` can line
 * the amounts up under the longest of them.
 */
export function useQuantityLabels({
  stated,
  received,
  correction,
  unresolved,
}: Input["labels"]): Record<Quantity, StockTextLayout | undefined> {
  return {
    stated: useQuantityLabel({ quantity: "stated", text: stated }),
    received: useQuantityLabel({ quantity: "received", text: received }),
    correction: useQuantityLabel({ quantity: "correction", text: correction }),
    unresolved: useQuantityLabel({ quantity: "unresolved", text: unresolved }),
  };
}
