import {
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { getOrderedLockCaptionSlots } from "./getOrderedLockCaptionSlots";
import { getOrderedLockOperationSlots } from "./getOrderedLockOperationSlots";
import { getOrderedLockResourceSlots } from "./getOrderedLockResourceSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../OrderedLockAcquisition.schema";

type OrderedLockSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _buildLeftColumnRelations(
  showOriginalOrder: boolean,
): StockTextNeighbors[] {
  const middleOrder = [
    "operations.0.label",
    ...(showOriginalOrder
      ? ["operations.0.originalOrder.0", "operations.0.originalOrder.1"]
      : []),
    "operations.1.label",
    ...(showOriginalOrder
      ? ["operations.1.originalOrder.0", "operations.1.originalOrder.1"]
      : []),
    "copy.context",
  ];
  const topHeaders = ["copy.before", "copy.after"];
  return [
    { slotId: "copy.before", below: middleOrder },
    { slotId: "copy.after", below: middleOrder },
    ...middleOrder.map((slotId, index) => {
      return {
        slotId,
        above: [...topHeaders, ...middleOrder.slice(0, index)],
        below: middleOrder.slice(index + 1),
      };
    }),
  ];
}

function _buildCardPairRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const trays = input.resources.flatMap((_, index) => {
    return [
      { slotId: `resources.${index}.label`, below: [`resources.${index}.id`] },
      { slotId: `resources.${index}.id`, above: [`resources.${index}.label`] },
    ];
  });
  const tiles = input.operations.flatMap((operation, opIndex) => {
    return operation.requestedIds.flatMap((_, reqIndex) => {
      const labelId = `operations.${opIndex}.requests.${reqIndex}.label`;
      const idSlot = `operations.${opIndex}.requests.${reqIndex}.id`;
      return [
        { slotId: labelId, below: [idSlot] },
        { slotId: idSlot, above: [labelId] },
      ];
    });
  });
  return [...trays, ...tiles];
}

/**
 * Declares every `OrderedLockAcquisition` caption, resource tray, operation,
 * request tile, and optional original-order slot for
 * `orderedLockAcquisitionContract` and `OrderedLockAcquisition`.
 */
export function getOrderedLockTextSlots({
  input,
  theme,
}: Readonly<OrderedLockSlotContext>): readonly TextSlot[] {
  const slots: TextSlot[] = [
    ...getOrderedLockCaptionSlots({ input, theme }),
    ...getOrderedLockResourceSlots({ input, theme }),
    ...getOrderedLockOperationSlots({ input, theme }),
  ];
  const relations: StockTextNeighbors[] = [
    ..._buildLeftColumnRelations(input.showOriginalOrder),
    ..._buildCardPairRelations(input),
  ];
  return withStockTextClearance(slots, relations);
}
