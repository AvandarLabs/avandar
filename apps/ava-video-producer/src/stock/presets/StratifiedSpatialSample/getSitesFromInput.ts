import type { Input } from "./StratifiedSpatialSample.schema";

/** A site, the stratum it belongs to and whether it was selected. */
export type Site = Input["sites"][number] & {
  isSelected: boolean;
  /** The place of its stratum in the input. */
  stratumIndex: number;
};

/** All eligible sites in the order of the input. */
export function getSitesFromInput({
  sites,
  strata,
  selectedSiteIds,
}: Readonly<Input>): Site[] {
  const selected = new Set(selectedSiteIds);
  return sites.map((site) => {
    return {
      ...site,
      isSelected: selected.has(site.id),
      stratumIndex: strata.findIndex(({ id }) => {
        return id === site.stratumId;
      }),
    };
  });
}
