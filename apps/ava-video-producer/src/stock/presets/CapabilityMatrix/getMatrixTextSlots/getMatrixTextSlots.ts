import { getMatrixHeadingSlots } from "./getMatrixHeadingSlots";
import { getMatrixLegendSlots } from "./getMatrixLegendSlots";
import { getMatrixRowSlots } from "./getMatrixRowSlots";
import { getMatrixMetrics } from "./getMatrixSlotHelpers";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { MatrixSlotContext } from "./getMatrixTextSlots.types";

/**
 * Declares every enabled CapabilityMatrix text slot and fixed local bounds
 * for `capabilityMatrixContract` and `CapabilityMatrix`.
 */
export function getMatrixTextSlots(
  context: Readonly<MatrixSlotContext>,
): readonly TextSlot[] {
  const metrics = getMatrixMetrics(context);
  return [
    ...getMatrixHeadingSlots(context, metrics),
    ...getMatrixRowSlots(context, metrics),
    ...getMatrixLegendSlots(context, metrics),
  ];
}
