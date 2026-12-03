import {
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { getCacheCaptionSlots } from "./getCacheCaptionSlots";
import { getCacheOriginAndResponseSlots } from "./getCacheOriginAndResponseSlots";
import { getCacheStoredAndRequesterSlots } from "./getCacheStoredAndRequesterSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../CacheReuse.schema";

type CacheReuseSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _buildStoredRelations(showStoredValue: boolean): StockTextNeighbors[] {
  const belowValue = showStoredValue ? ["result.value.stored"] : [];
  return [
    {
      slotId: "request.key.stored",
      below: ["result.label.stored", ...belowValue],
    },
    {
      slotId: "result.label.stored",
      above: ["request.key.stored"],
      below: belowValue,
    },
    ...(showStoredValue
      ? [
          {
            slotId: "result.value.stored",
            above: ["result.label.stored", "request.key.stored"],
          },
        ]
      : []),
  ];
}

function _buildRelations(input: Readonly<Input>): StockTextNeighbors[] {
  return [
    { slotId: "request.label", below: ["systemLabels.cache"] },
    { slotId: "systemLabels.cache", above: ["request.label"] },
    { slotId: "systemLabels.requester", below: ["request.key.requester"] },
    { slotId: "request.key.requester", above: ["systemLabels.requester"] },
    ..._buildStoredRelations(input.showStoredValue),
    {
      slotId: "systemLabels.origin",
      below: ["result.label.origin", "result.value.origin"],
    },
    {
      slotId: "result.label.origin",
      above: ["systemLabels.origin"],
      below: ["result.value.origin"],
    },
    {
      slotId: "result.value.origin",
      above: ["result.label.origin", "systemLabels.origin"],
    },
    { slotId: "result.label.response", right: ["result.value.response"] },
    { slotId: "result.value.response", left: ["result.label.response"] },
  ];
}

/**
 * Declares every `CacheReuse` caption, participant, stored entry, origin, and
 * response text slot for `cacheReuseContract` and `CacheReuse`.
 */
export function getCacheReuseTextSlots({
  input,
  theme,
}: Readonly<CacheReuseSlotContext>): readonly TextSlot[] {
  const slots = [
    ...getCacheCaptionSlots({ input, theme }),
    ...getCacheStoredAndRequesterSlots({ input, theme }),
    ...getCacheOriginAndResponseSlots({ input, theme }),
  ];
  return withStockTextClearance(slots, _buildRelations(input));
}
