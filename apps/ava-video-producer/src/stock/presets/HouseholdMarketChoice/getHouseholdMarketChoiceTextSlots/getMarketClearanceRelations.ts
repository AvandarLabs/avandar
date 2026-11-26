import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../HouseholdMarketChoice.schema";

function _buildProductRelations(
  labelIds: readonly string[],
  priceIds: readonly string[],
): StockTextNeighbors[] {
  const labelRelations = labelIds.map((slotId, index) => {
    return {
      slotId,
      above: ["scenarioCaption"],
      below: [priceIds[index]],
      left: labelIds.slice(0, index),
      right: labelIds.slice(index + 1),
    };
  });
  const priceRelations = priceIds.map((slotId, index) => {
    return {
      slotId,
      above: ["scenarioCaption", labelIds[index]],
      left: priceIds.slice(0, index),
      right: priceIds.slice(index + 1),
    };
  });
  return [...labelRelations, ...priceRelations];
}

/**
 * Returns symmetric transitive horizontal and vertical clearance relations
 * for `household-market-choice` headings, shelf products, roles, and footer.
 */
export function getMarketClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const productLabelIds = input.products.map((_product, index) => {
    return `products.${index}.label`;
  });
  const productPriceIds = input.products.map((_product, index) => {
    return `products.${index}.price`;
  });
  const bottomRowIds = [
    ...(input.showRemainingBalance
      ? ["labels.remaining", "balance.value"]
      : []),
    "labels.total",
    "checkout.total",
    "labels.unit",
  ];
  const bottomRowRelations = bottomRowIds.map((slotId, index) => {
    return {
      slotId,
      below: ["labels.tender"],
      left: bottomRowIds.slice(0, index),
      right: bottomRowIds.slice(index + 1),
    };
  });
  return [
    {
      slotId: "scenarioCaption",
      below: [...productLabelIds, ...productPriceIds],
    },
    ..._buildProductRelations(productLabelIds, productPriceIds),
    { slotId: "labels.shopper", right: ["labels.retailer"] },
    { slotId: "labels.retailer", left: ["labels.shopper"] },
    ...bottomRowRelations,
    { slotId: "labels.tender", above: bottomRowIds },
  ];
}
