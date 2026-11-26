import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../RetailShelfReplenishment.schema";

function _getGoodColumnRelations(input: Readonly<Input>): StockTextNeighbors[] {
  return input.goods.flatMap((_good, index) => {
    const labelId = `goods.${index}.label`;
    const quantityId = `goods.${index}.quantity`;
    const aboveLabel =
      index === 0
        ? ["labels.delivery"]
        : input.showQuantityLabels
          ? [`goods.${index - 1}.quantity`]
          : [`goods.${index - 1}.label`];
    const nextBelow =
      index + 1 < input.goods.length
        ? [`goods.${index + 1}.label`]
        : ["labels.unit"];
    if (!input.showQuantityLabels) {
      return [{ slotId: labelId, above: aboveLabel, below: nextBelow }];
    }
    return [
      { slotId: labelId, above: aboveLabel, below: [quantityId] },
      { slotId: quantityId, above: [labelId], below: nextBelow },
    ];
  });
}

/** Returns symmetric local clearance relations for retail shelf slots. */
export function getShelfClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const lastGoodBottom = input.showQuantityLabels
    ? `goods.${input.goods.length - 1}.quantity`
    : `goods.${input.goods.length - 1}.label`;
  const orderRelations: StockTextNeighbors[] = input.showOrderSlip
    ? [
        {
          slotId: "labels.order",
          right: ["labels.retailer"],
          below: ["labels.delivery"],
        },
      ]
    : [];
  return [
    ...orderRelations,
    {
      slotId: "labels.delivery",
      above: input.showOrderSlip ? ["labels.order"] : [],
      right: ["labels.retailer"],
      below: ["goods.0.label"],
    },
    {
      slotId: "labels.retailer",
      left: input.showOrderSlip
        ? ["labels.order", "labels.delivery"]
        : ["labels.delivery"],
      below: ["labels.shopper"],
    },
    ..._getGoodColumnRelations(input),
    {
      slotId: "labels.unit",
      above: [lastGoodBottom],
      right: ["labels.shopper"],
      below: ["scenarioCaption"],
    },
    {
      slotId: "labels.shopper",
      above: ["labels.retailer"],
      left: ["labels.unit"],
      below: ["scenarioCaption"],
    },
    {
      slotId: "scenarioCaption",
      above: ["labels.unit", "labels.shopper"],
    },
  ];
}
