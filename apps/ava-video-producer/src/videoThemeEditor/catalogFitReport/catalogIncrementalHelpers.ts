import { stockContracts } from "../../stock/registry/stockContracts";
import type { ThemeDraft } from "../ThemeDrafts/ThemeDrafts";
import type { CatalogFitSnapshot } from "./catalogFitReport.types";

type StockPresetKey = keyof typeof stockContracts;
type PartialStockContracts = Partial<
  Record<StockPresetKey, (typeof stockContracts)[StockPresetKey]>
>;

/**
 * Returns the sorted item ids whose per-item override patches differ between
 * two theme drafts.
 */
export function getChangedOverrideItemIds(
  options: Readonly<{
    previousOverrides: ThemeDraft["overrides"];
    nextOverrides: ThemeDraft["overrides"];
  }>,
): string[] {
  const { previousOverrides, nextOverrides } = options;
  const itemIds = new Set([
    ...Object.keys(previousOverrides),
    ...Object.keys(nextOverrides),
  ]);
  return [...itemIds]
    .filter((itemId) => {
      return (
        JSON.stringify(previousOverrides[itemId] ?? null) !==
        JSON.stringify(nextOverrides[itemId] ?? null)
      );
    })
    .sort();
}

/**
 * Picks only the stock contracts matching `itemIds`, returning `undefined`
 * when any changed id is not a known stock preset (requiring a full check).
 */
export function selectChangedStockContracts(
  itemIds: readonly string[],
): Readonly<PartialStockContracts> | undefined {
  if (itemIds.length === 0) {
    return undefined;
  }
  const selected: PartialStockContracts = {};
  for (const itemId of itemIds) {
    if (!(itemId in stockContracts)) {
      return undefined;
    }
    const presetKey = itemId as StockPresetKey;
    selected[presetKey] = stockContracts[presetKey];
  }
  return selected;
}

/**
 * Replaces fixture failures for `updatedPresetIds` inside a previously
 * completed catalog snapshot so single-motion edits avoid re-checking the
 * entire catalog.
 */
export function buildIncrementalCatalogSnapshot(
  options: Readonly<{
    previousSnapshot: Readonly<CatalogFitSnapshot>;
    updatedPresetIds: readonly string[];
    updatedFailedIds: readonly string[];
    revision: string;
  }>,
): CatalogFitSnapshot {
  const { previousSnapshot, updatedPresetIds, updatedFailedIds, revision } =
    options;
  const updatedSet = new Set(updatedPresetIds);
  const retainedFailures = previousSnapshot.failedIds.filter((fixtureId) => {
    const presetId = fixtureId.split(":")[0] ?? "";
    return !updatedSet.has(presetId);
  });
  const nextFailedIds = [
    ...new Set([...retainedFailures, ...updatedFailedIds]),
  ];
  return {
    revision,
    total: previousSnapshot.total,
    checked: previousSnapshot.total,
    pending: 0,
    failed: nextFailedIds.length,
    failedIds: nextFailedIds,
    isComplete: true,
  };
}
