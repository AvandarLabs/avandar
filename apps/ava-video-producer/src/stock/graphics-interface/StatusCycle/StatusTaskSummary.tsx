import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { ChartText } from "../../graphics-charts/ChartText";
import { getChartSlot } from "../../presets/legacy/getChartTextSlot";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import type { Drawing } from "./StatusCycle.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the status task summary layer for StatusCycle. */
export function StatusTaskSummary(props: Readonly<Props>): ReactNode {
  return (
    <>
      <ChartText
        slot={getChartSlot(props.textSlots, "displayCopy.sampleTask")}
        role="footnote"
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["status-cycle"].sampleTask,
        })}
      </ChartText>
      <ChartText
        slot={{
          ...getChartSlot(props.textSlots, "progress"),
          text: `${Math.round(props.progress * 100)}%`,
        }}
        role="footnote"
        fill={props.accent}
      >
        {Math.round(props.progress * 100)}%
      </ChartText>
    </>
  );
}
