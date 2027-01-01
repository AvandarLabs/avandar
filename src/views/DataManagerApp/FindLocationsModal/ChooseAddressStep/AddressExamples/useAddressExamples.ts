import { useQuery } from "@avandar/query-hooks";
import { prop } from "@avandar/utils";
import { columnIdsToOriginalNames } from "@/views/DataManagerApp/FindLocationsModal/addressColumnChoices/addressColumnChoiceHelpers";
import { EXAMPLE_ADDRESS_COUNT } from "@/views/DataManagerApp/FindLocationsModal/findLocations.constants";
import { useFindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

/** A few of the addresses the chosen columns make, read in the browser. */
export type AddressExamplesState = {
  examples: readonly string[];
  isLoading: boolean;
  isError: boolean;
};

/**
 * Reads three of the addresses the chosen columns make, joined in the chosen
 * order, from the dataset in the browser. Nothing leaves the browser.
 */
export function useAddressExamples(
  addressColumnIds: readonly DatasetColumn.Id[],
): AddressExamplesState {
  const context = useFindLocationsContext();
  const { columns, datasetId, services, userId, workspaceId } = context;
  const addressColumnOriginalNames = columnIdsToOriginalNames({
    columnIds: addressColumnIds,
    columns,
  });
  const isEnabled = addressColumnOriginalNames.length > 0;
  const [collected, isLoading, queryResult] = useQuery({
    queryKey: [
      "findLocations",
      "examples",
      { userId, workspaceId, datasetId },
      addressColumnOriginalNames,
    ],
    queryFn: async () => {
      // The examples show the address as written, so no country is appended.
      return await services.collectAddressChains({
        workspaceId,
        datasetId,
        addressColumnOriginalNames,
        countryName: "",
        onlyMissing: false,
        limit: EXAMPLE_ADDRESS_COUNT,
      });
    },
    enabled: isEnabled,
    // Address text is never persisted, and is dropped once nothing shows it.
    meta: { persist: false },
    gcTime: 0,
  });
  const examples = (collected?.chains ?? []).map(prop("addressText"));
  return {
    examples: isEnabled ? examples : [],
    isLoading: isEnabled && isLoading,
    isError: isEnabled && queryResult.isError,
  };
}
