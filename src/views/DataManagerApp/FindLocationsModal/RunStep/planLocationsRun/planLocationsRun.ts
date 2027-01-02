import {
  countDistinctFirstLookups,
  firstLookupText,
} from "@/views/DataManagerApp/FindLocationsModal/chainLookups/chainLookupHelpers";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type { RunSummary } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/** What one press of "Find locations" sends. */
export type LocationsRunPlan = {
  chainsToSend: readonly GeocodeChain[];

  /** Distinct first-lookup texts in `chainsToSend`. */
  lookupCount: number;

  /** True when the workspace has fewer lookups left than the run needs. */
  isTrimmedByAllowance: boolean;

  /** True when the dataset has more new addresses than one run takes. */
  isCappedAtMaximum: boolean;
};

function _chooseChainsWithinAllowance(
  summary: Readonly<RunSummary>,
): GeocodeChain[] {
  const { rowCountByAddressKey, remainingLookups } = summary;
  const chosenTexts = new Set<string>();
  return summary.chains
    .toSorted((first, second) => {
      return (
        (rowCountByAddressKey[second.addressKey] ?? 0) -
        (rowCountByAddressKey[first.addressKey] ?? 0)
      );
    })
    .filter((chain) => {
      const text = firstLookupText(chain);
      if (!chosenTexts.has(text) && chosenTexts.size >= remainingLookups) {
        return false;
      }
      chosenTexts.add(text);
      return true;
    });
}

/**
 * Decides which addresses a run sends, for the page that describes the run
 * and starts it. When the workspace has fewer lookups left than the run
 * needs, it sends only what they cover, starting with the addresses shared by
 * the most rows so a partial run locates as many rows as it can.
 *
 * A selection with a `chainsRefusal` sends nothing. Trimming could otherwise
 * leave the bad address out and send the rest of a refused selection.
 */
export function planLocationsRun(
  summary: Readonly<RunSummary>,
): LocationsRunPlan {
  const isTrimmedByAllowance =
    summary.remainingLookups < summary.lookupsNeededCount;
  const allowedChains = isTrimmedByAllowance
    ? _chooseChainsWithinAllowance(summary)
    : summary.chains;
  const chainsToSend = summary.chainsRefusal === undefined ? allowedChains : [];
  return {
    chainsToSend,
    lookupCount: countDistinctFirstLookups(chainsToSend),
    isTrimmedByAllowance,
    isCappedAtMaximum: summary.addressesToFindCount > summary.chains.length,
  };
}
