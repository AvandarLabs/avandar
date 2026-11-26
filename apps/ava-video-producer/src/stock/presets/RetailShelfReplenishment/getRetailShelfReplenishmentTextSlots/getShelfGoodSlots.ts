import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import {
  createShelfBaseSlot,
  createShelfSecondaryRawSlot,
} from "./getShelfSlotHelpers";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../RetailShelfReplenishment.schema";
import type { ShelfFramePose } from "../RetailShelfReplenishmentTextGeometry";

/** Shared context for declaring Retail Shelf Replenishment good slots. */
export type ShelfGoodContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly ShelfFramePose[];
};

function _createGoodLabelBaseSlot(
  goodIndex: number,
  context: Readonly<ShelfGoodContext>,
): WrappedTextSlot {
  return createShelfBaseSlot(
    {
      fieldPath: ["goods", goodIndex, "label"],
      text: context.input.goods[goodIndex].label,
      x: 42,
      y: 170 + goodIndex * 105,
      width: 108,
      fontSize: 12,
      maxLines: 5,
    },
    context.theme,
  );
}

function _createGoodQuantityBaseSlot(
  goodIndex: number,
  context: Readonly<ShelfGoodContext>,
): SingleLineTextSlot {
  const seen = [
    ...new Set(
      context.timeline.map((pose) => {
        return String(pose.shelfQuantities[goodIndex]);
      }),
    ),
  ];
  return createShelfSecondaryRawSlot(
    {
      fieldPath: ["goods", goodIndex, "quantity"],
      text: seen[0],
      envelopeTexts: seen.length > 1 ? seen : undefined,
      x: 42,
      y: 252 + goodIndex * 105,
      width: STOCK_TEXT_CANVAS.width,
    },
    context.theme,
  );
}

/** Declares un-cleared good label slots and optional raw quantity slots. */
export function getShelfGoodBaseSlots(
  context: Readonly<ShelfGoodContext>,
): TextSlot[] {
  return context.input.goods.flatMap((_good, goodIndex) => {
    const label = _createGoodLabelBaseSlot(goodIndex, context);
    if (!context.input.showQuantityLabels) {
      return [label];
    }
    return [label, _createGoodQuantityBaseSlot(goodIndex, context)];
  });
}
