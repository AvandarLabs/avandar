import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { ChartText } from "../../graphics-charts/ChartText";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import type { Drawing } from "./StatusCycle.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the status task summary layer for StatusCycle. */
export function StatusTaskSummary({
  textSlots,
  progress,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <ChartText
        slot={getChartSlot(textSlots, "displayCopy.sampleTask")}
        role="footnote"
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["status-cycle"].sampleTask,
        })}
      </ChartText>
      <ChartText
        slot={{
          ...getChartSlot(textSlots, "progress"),
          text: `${Math.round(progress * 100)}%`,
        }}
        role="footnote"
        fill={accent}
      >
        {Math.round(progress * 100)}%
      </ChartText>
    </>
  );
}
