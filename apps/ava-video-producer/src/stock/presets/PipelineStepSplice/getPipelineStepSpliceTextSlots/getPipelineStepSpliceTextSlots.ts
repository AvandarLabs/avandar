import { getSpliceThemeMetrics } from "../PipelineStepSpliceTextGeometry";
import { getSpliceHeaderAndStepSlots } from "./getSpliceHeaderAndStepSlots";
import { getSplicePreviewSlots } from "./getSplicePreviewSlots";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { Input } from "../PipelineStepSplice.schema";

/**
 * Declares every painted text slot for `pipeline-step-splice` using pure
 * authored header, step card, mid-drop motion, and preview panel geometry.
 *
 * Called by `pipelineStepSpliceContract` for Node preflight and by
 * `PipelineStepSplice` for checked SVG drawing.
 */
export function getPipelineStepSpliceTextSlots({
  input,
  theme,
}: StockTextSlotContext<Input>): TextSlot[] {
  const metrics = getSpliceThemeMetrics(theme);
  return [
    ...getSpliceHeaderAndStepSlots(input, theme, metrics),
    ...getSplicePreviewSlots(input, theme, metrics),
  ].map((slot) => {
    if (!slot.availableBounds) {
      return slot;
    }
    return {
      ...slot,
      availableBounds: {
        ...slot.availableBounds,
        width: Math.max(0.01, slot.availableBounds.width),
        height: Math.max(0.01, slot.availableBounds.height),
      },
    };
  });
}
