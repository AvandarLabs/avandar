import { getStockTextLayoutFromSlot } from "../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { buildSlotIssuesMessage } from "./buildSlotIssuesMessage";
import type {
  StockTextLayout,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitCollector } from "./textFit.types";

type Options = {
  collector: TextFitCollector | undefined;
  slot: TextSlot;
};

/**
 * Measures the wrapped or single-line layout a custom painter needs.
 * During preflight, a failed measurement records its issues and returns
 * undefined. During drawing, a failed measurement throws.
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
