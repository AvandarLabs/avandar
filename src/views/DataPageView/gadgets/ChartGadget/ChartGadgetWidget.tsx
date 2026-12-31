import { useGadgetResult } from "@/views/DataPageView/gadgets/data/useGadgetResult/useGadgetResult";
import { ChartResult } from "./ChartResult";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { GadgetWidgetProps } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { ReactNode } from "react";

/** Draws the ready result shared with the gadget frame. */
export function ChartGadgetWidget({
  block,
  settings,
  data,
  filters,
}: GadgetWidgetProps<ChartGadgetSettings>): ReactNode {
  const { load } = useGadgetResult({ block, data, filters, isReady: true });
  if (
    (load?.status !== "ready" && load?.status !== "paused") ||
    load.result?.type !== "rows"
  ) {
    return null;
  }
  return (
    <ChartResult
      blockId={block.id}
      settings={settings}
      result={load.result.rows}
      filters={filters}
    />
  );
}
