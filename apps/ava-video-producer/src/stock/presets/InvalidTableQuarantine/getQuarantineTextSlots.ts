import { getQuarantineLabelSlots } from "./getQuarantineLabelSlots";
import { getQuarantineRowSlots } from "./getQuarantineRowSlots";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "./InvalidTableQuarantine.schema";
/** Complete quarantine text shared by its contract and drawing. */
export function getQuarantineTextSlots(
  context: StockTextSlotContext<Input>,
): readonly TextSlot[] {
  const labels = getQuarantineLabelSlots(context);
  return [...labels, ...getQuarantineRowSlots(context, labels)];
}
