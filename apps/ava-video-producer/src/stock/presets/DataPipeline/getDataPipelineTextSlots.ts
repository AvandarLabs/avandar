import { getDataPipelineHeaderLayout } from "./getDataPipelineHeaderLayout";
import { getDataPipelineStageLayout } from "./getDataPipelineStageLayout";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { DataPipelineInput } from "./DataPipeline.schema";

/** Painted labels, ordinals, headers and endpoints. Progress has no text. */
export function getDataPipelineTextSlots({
  input,
  theme,
}: GetDataPipelineTextSlotsOptions): readonly SingleLineTextSlot[] {
  const header = getDataPipelineHeaderLayout({ heading: input.heading, theme });
  return [
    header.eyebrow,
    header.heading,
    ...input.stages.flatMap((stage, index) => {
      const layout = getDataPipelineStageLayout({ stage, index, theme });
      return [layout.ordinal, layout.label, layout.detail];
    }),
    header.input,
    header.output,
  ];
}

type GetDataPipelineTextSlotsOptions = StockTextSlotContext<DataPipelineInput>;
