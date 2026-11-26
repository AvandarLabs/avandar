import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MarketCaptionSlots } from "./MarketCaptionSlots/MarketCaptionSlots";
import { MarketCheckedLabel } from "./MarketCheckedLabel";
import { MarketCheckedRawText } from "./MarketCheckedRawText";
import type { Input } from "./HouseholdMarketChoice.schema";
import type { ReactNode } from "react";

type Props = { input: Input };
const CAPTION_SLOT_IDS = [
  "scenarioCaption",
  "labels.shopper",
  "labels.retailer",
] as const;

/** Shelf and role labels leave a clear physical selection corridor. */
export function MarketLabels({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <MarketCaptionSlots slotIds={CAPTION_SLOT_IDS} />
      {input.products.map((product, index) => {
        return (
          <g key={product.id}>
            <MarketCheckedLabel slotId={`products.${index}.label`} />
            <MarketCheckedRawText
              slotId={`products.${index}.price`}
              fill={tokens.color.textMuted}
            />
          </g>
        );
      })}
    </g>
  );
}
