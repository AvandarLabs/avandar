import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { buildSlotIssuesMessage } from "./buildSlotIssuesMessage";
import type {
  SingleLineTextSlot,
  StockTextLayout,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitCollector } from "./textFit.types";

type Options = {
  collector: TextFitCollector | undefined;
  slot: SingleLineTextSlot;
};

/**
 * Measures a slot a custom painter needs the run of. Under a collector a
 * failure is recorded and nothing is drawn. Otherwise it throws, as drawing
 * an unchecked line would.
 */
export function measureSlotForPaint({
  collector,
  slot,
}: Readonly<Options>): StockTextLayout | undefined {
  const measured = collector
    ? collector.report(slot)
    : getStockTextLayoutFromSlot(slot);
  if (measured.ok) {
    return measured.value;
  }
  if (collector) {
    return undefined;
  }
  throw new Error(buildSlotIssuesMessage(measured.issues));
}
