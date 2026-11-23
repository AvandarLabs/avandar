import { getSchemaMappingPanelLayout } from "./getSchemaMappingPanelLayout";
import { getSchemaMappingRowSlots } from "./getSchemaMappingRowSlots";
import { getSchemaMappingStaticTextSlots } from "./getSchemaMappingStaticTextSlots";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { SchemaMappingInput } from "./SchemaMapping.schema";

/** Every source, target, type and constant. Check glyphs contain no text. */
export function getSchemaMappingTextSlots({
  input,
  theme,
}: GetSchemaMappingTextSlotsOptions): readonly SingleLineTextSlot[] {
  const copy = getSchemaMappingStaticTextSlots(theme);
  return [
    copy.heading,
    getSchemaMappingPanelLayout({ title: input.sourceLabel, index: 0, theme })
      .title,
    getSchemaMappingPanelLayout({ title: input.targetLabel, index: 1, theme })
      .title,
    ...input.mappings.flatMap((mapping, index) => {
      const slots = getSchemaMappingRowSlots({ mapping, index, theme });
      return [slots.source, slots.target, slots.type];
    }),
    copy.caption,
  ];
}

type GetSchemaMappingTextSlotsOptions =
  StockTextSlotContext<SchemaMappingInput>;
