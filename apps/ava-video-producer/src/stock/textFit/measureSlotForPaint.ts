import {
  buildOwnBoundsIssuesMessage,
  getTextFitInsideOwnBounds,
} from "./getTextFitInsideOwnBounds";
import type {
  StockTextLayout,
  TextSlot,
} from "../contracts/stockTextLayout/stockTextLayout.types";
import type { TextFitCollector } from "./textFit.types";

type MeasureOptions = {
  collector: TextFitCollector | undefined;
  slot: TextSlot;
};

/** Other wording the same box can hold at another moment of the motion. */
export type SlotWitness = Pick<TextSlot, "text" | "slotId" | "fieldPath">;

type Options = MeasureOptions & {
  /**
   * Wording to check in the same box without painting it. Classic skips
   * these when its slot measured, because it admits only the wording on
   * screen.
   */
  witnesses?: readonly SlotWitness[];
};

function _measureSlot({
  collector,
  slot,
}: Readonly<MeasureOptions>): StockTextLayout | undefined {
  const measured = collector
    ? collector.report(slot)
    : getTextFitInsideOwnBounds(slot);
  if (measured.ok) {
    return measured.value;
  }
  if (collector) {
    return undefined;
  }
  throw new Error(buildOwnBoundsIssuesMessage(measured.issues));
}

/**
 * Measures the wrapped or single-line layout a custom painter needs, for
 * example to place an underline or to paint in a moving group's coordinates.
 * Witnesses are then checked in the same box, except one that shares the
 * slot's id. Under Classic they are skipped only when the slot itself
 * measured: a Classic slot that fails preflight still has its witnesses
 * checked. During preflight, a failed measurement records its issues and
 * returns undefined. During drawing, a failed measurement throws.
 */
export function measureSlotForPaint({
  collector,
  slot,
  witnesses = [],
}: Readonly<Options>): StockTextLayout | undefined {
  const measured = _measureSlot({ collector, slot });
  if (measured?.profile !== "classic") {
    witnesses.forEach((witness) => {
      if (witness.slotId !== slot.slotId) {
        _measureSlot({ collector, slot: { ...slot, ...witness } });
      }
    });
  }
  return measured;
}
