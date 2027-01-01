import { getRefusalFromGeocodeChains } from "$/utils/geocoding/getRefusalFromGeocodeChains/getRefusalFromGeocodeChains";
import { countDistinctFirstLookups } from "@/views/DataManagerApp/FindLocationsModal/chainLookups/chainLookupHelpers";
import type { CollectAddressChainsResult } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type {
  LookupAllowance,
  RunSummary,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

type GetRunSummaryFromCollectedAddressesOptions = {
  countryCode: string;
  language: string;

  /**
   * The addresses a run would send. Collect them with
   * `onlyMissing: !isChangingAddress`, because found locations match by
   * address columns alone and still look done after a country change.
   */
  collected: CollectAddressChainsResult;
  allowance: LookupAllowance;

  /** From `isChangingAddressSettings`. */
  isChangingAddress: boolean;
};

/**
 * Counts what a run would send, for the page where a person agrees to send
 * their dataset's addresses. Saving changed settings discards every found
 * location, so every address then counts as new.
 */
export function getRunSummaryFromCollectedAddresses(
  options: Readonly<GetRunSummaryFromCollectedAddressesOptions>,
): RunSummary {
  const { collected, isChangingAddress } = options;
  const { chains, distinctAddressCount } = collected;
  const addressesToFindCount = isChangingAddress
    ? distinctAddressCount
    : collected.missingAddressCount;
  return {
    countryCode: options.countryCode,
    language: options.language,
    chains,
    // Nothing left to find is a finished dataset, not a refused selection.
    chainsRefusal:
      chains.length === 0 ? undefined : getRefusalFromGeocodeChains(chains),
    rowCountByAddressKey: collected.rowCountByAddressKey,
    rowCount: collected.rowCount,
    distinctAddressCount,
    alreadyFoundCount: distinctAddressCount - addressesToFindCount,
    addressesToFindCount,
    lookupsNeededCount: countDistinctFirstLookups(chains),
    remainingLookups: options.allowance.remaining,
    isChangingAddress,
  };
}
