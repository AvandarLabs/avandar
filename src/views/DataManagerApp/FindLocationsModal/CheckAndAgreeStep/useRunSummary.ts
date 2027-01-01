import { useQuery } from "@avandar/query-hooks";
import { MAX_CHAINS_PER_JOB } from "$/utils/geocoding/geocoding.constants";
import { columnIdsToOriginalNames } from "@/views/DataManagerApp/FindLocationsModal/addressColumnChoices/addressColumnChoiceHelpers";
import { getRunSummaryFromCollectedAddresses } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/getRunSummaryFromCollectedAddresses/getRunSummaryFromCollectedAddresses";
import { isChangingAddressSettings } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/isChangingAddressSettings/isChangingAddressSettings";
import { getCountryNameFromCodeAndLanguage } from "@/views/DataManagerApp/FindLocationsModal/countryOptions/countryOptionHelpers";
import { useFindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import type {
  AddressSettingsDraft,
  RunSummary,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type {
  FindLocationsContextValue,
  FlowSetupStatus,
} from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";

/**
 * What the "Check and agree" page knows about the run.
 *
 * - `choiceMissing`: the dataset no longer has one of the chosen columns, or
 *   no country is chosen. Only the address page can fix that.
 * - `failed`: the saved settings, the addresses or the lookups left could
 *   not be read.
 */
export type RunSummaryState =
  | { status: "choiceMissing" }
  | { status: "counting" }
  | { status: "failed" }
  | { status: "ready"; summary: RunSummary };

/** Which addresses to count, as plain values that can go in a query key. */
type CountRequest = {
  addressColumnOriginalNames: string[];
  countryCode: string;
  language: string;
  isChangingAddress: boolean;
};

/** Undefined when the country or one of the chosen columns is missing. */
function _makeCountRequest(
  options: Readonly<
    Pick<FindLocationsContextValue, "choices" | "saved"> & {
      draft: AddressSettingsDraft;
    }
  >,
): CountRequest | undefined {
  const { choices, draft, saved } = options;
  const { addressColumnIds, countryCode, language } = draft;
  const addressColumnOriginalNames = columnIdsToOriginalNames({
    columnIds: addressColumnIds,
    columns: choices,
  });
  // A column the dataset no longer offers has no name here.
  return countryCode === undefined ||
    addressColumnOriginalNames.length === 0 ||
    addressColumnOriginalNames.length < addressColumnIds.length
    ? undefined
    : {
        addressColumnOriginalNames,
        countryCode,
        language,
        isChangingAddress: isChangingAddressSettings({ draft, saved }),
      };
}

/** Reads the addresses in the browser and the lookups left, and counts. */
async function _countRun(
  options: Readonly<
    Pick<
      FindLocationsContextValue,
      "datasetId" | "services" | "workspaceId"
    > & { request: CountRequest }
  >,
): Promise<RunSummary> {
  const { datasetId, request, services, workspaceId } = options;
  const { countryCode, language, isChangingAddress } = request;
  const [collected, allowance] = await Promise.all([
    services.collectAddressChains({
      workspaceId,
      datasetId,
      addressColumnOriginalNames: request.addressColumnOriginalNames,
      countryName: getCountryNameFromCodeAndLanguage({ countryCode, language }),
      onlyMissing: !isChangingAddress,
      limit: MAX_CHAINS_PER_JOB,
    }),
    services.getAllowance({ workspaceId }),
  ]);
  return getRunSummaryFromCollectedAddresses({
    countryCode,
    language,
    collected,
    allowance,
    isChangingAddress,
  });
}

function _makeState(options: {
  summary: RunSummary | undefined;
  isChoiceMissing: boolean;
  isError: boolean;
  setupStatus: FlowSetupStatus;
}): RunSummaryState {
  const { setupStatus, summary } = options;
  if (options.isChoiceMissing) {
    return { status: "choiceMissing" };
  }
  if (options.isError || setupStatus === "failed") {
    return { status: "failed" };
  }
  // A count for settings that may have changed could miss that a run would
  // discard locations.
  return summary === undefined || setupStatus === "reading"
    ? { status: "counting" }
    : { status: "ready", summary };
}

/**
 * Collects, in the browser, the addresses a run would send for `draft`, and
 * reads the workspace's lookups left this month. When the draft keeps the
 * saved settings, only addresses not looked up yet are counted. It counts
 * again when the saved settings change, because that can discard locations.
 *
 * @param options.agreedSummary What the person already agreed to, when they
 *   did. It is returned as is, and nothing is counted again meanwhile.
 */
export function useRunSummary(
  options: Readonly<{
    draft: AddressSettingsDraft;
    agreedSummary: RunSummary | undefined;
  }>,
): RunSummaryState {
  const { agreedSummary, draft } = options;
  const context = useFindLocationsContext();
  const { choices, datasetId, saved, services, setupStatus, userId } = context;
  const { workspaceId } = context;
  const request = _makeCountRequest({ choices, draft, saved });
  const [summary, , queryResult] = useQuery({
    queryKey: [
      "findLocations",
      "summary",
      { userId, workspaceId, datasetId, savedAt: saved?.updatedAt },
      request,
      // The services are functions, which the key's hash leaves out.
      services,
    ],
    queryFn: async () => {
      if (request === undefined) {
        throw new Error("Columns and a country are required to count a run");
      }
      return _countRun({ datasetId, services, workspaceId, request });
    },
    enabled:
      request !== undefined &&
      agreedSummary === undefined &&
      setupStatus === "current",
    // Address text is never persisted, and is dropped once nothing shows it.
    meta: { persist: false },
    gcTime: 0,
  });
  return agreedSummary === undefined
    ? _makeState({
        summary,
        isChoiceMissing: request === undefined,
        isError: queryResult.isError,
        setupStatus,
      })
    : { status: "ready", summary: agreedSummary };
}
