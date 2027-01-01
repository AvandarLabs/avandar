import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";

/** The text a run looks up first for an address: its most specific level. */
export function firstLookupText(chain: GeocodeChain): string {
  return chain.levels[0]?.text ?? chain.addressText;
}

/**
 * How many lookups a run starts with: one per distinct first-lookup text.
 * This is what the start function checks against the workspace's lookups.
 */
export function countDistinctFirstLookups(
  chains: readonly GeocodeChain[],
): number {
  return new Set(
    chains.map((chain) => {
      return firstLookupText(chain);
    }),
  ).size;
}
