import { getSourceMergeDestinationLayout } from "./getSourceMergeDestinationLayout";
import { getSourceMergeSourceLayout } from "./getSourceMergeSourceLayout";
import { getSourceMergeStaticTextSlots } from "./getSourceMergeStaticTextSlots";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { SourceMergeInput } from "./SourceMerge.schema";

/** Every painted string, in SVG order. Packets and slots have no text. */
export function getSourceMergeTextSlots({
  input,
  theme,
}: GetSourceMergeTextSlotsOptions): readonly SingleLineTextSlot[] {
  const copy = getSourceMergeStaticTextSlots(theme);
  const destination = getSourceMergeDestinationLayout({
    destination: input.destination,
    theme,
  });
  return [
    copy.heading,
    ...input.sources.flatMap((source, index) => {
      const layout = getSourceMergeSourceLayout({ source, index, theme });
      return [layout.kind, layout.name];
    }),
    copy.merge,
    destination.label,
    destination.detail,
    copy.footer,
  ];
}

type GetSourceMergeTextSlotsOptions = StockTextSlotContext<SourceMergeInput>;
