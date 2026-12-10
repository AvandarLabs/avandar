import { stockContracts } from "../../stock/registry/stockContracts";

type StockPresetKey = keyof typeof stockContracts;
type PartialStockContracts = Partial<
  Record<StockPresetKey, (typeof stockContracts)[StockPresetKey]>
>;

/**
 * Picks the stock contracts for `itemIds`, or `undefined` when the list is
 * empty or names anything that is not a stock preset. Used by
 * `useCatalogProposedFitFixes` to rebuild only the failing presets' examples
 * when it verifies proposed fixes.
 */
export function selectChangedStockContracts(
  itemIds: readonly string[],
): Readonly<PartialStockContracts> | undefined {
  if (itemIds.length === 0) {
    return undefined;
  }
  const areAllStockPresets = itemIds.every((itemId) => {
    return itemId in stockContracts;
  });
  if (!areAllStockPresets) {
    return undefined;
  }
  return itemIds.reduce<PartialStockContracts>((selected, itemId) => {
    const presetKey = itemId as StockPresetKey;
    selected[presetKey] = stockContracts[presetKey];
    return selected;
  }, {});
}
