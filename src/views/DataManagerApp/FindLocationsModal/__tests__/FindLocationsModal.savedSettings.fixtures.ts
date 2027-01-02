/** The app's real saved-settings query, over faked reads, for the tests. */
import { QueryClient } from "@tanstack/react-query";
import { vi } from "vitest";
import { makeCatalogTestDataset } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { cleanup } from "@/test-utils";
import {
  TEST_DATASET_ID,
  TEST_USER_ID,
  TEST_WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { User } from "$/models/User/User";
import type { CatalogQuery } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import type { SavedAddressSettings } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/**
 * The query client saved-settings queries are bound to. A test that reads
 * them with `useQuery` must render with this client, because the query only
 * exposes data its own client verified.
 */
export const TEST_QUERY_CLIENT = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

async function _readNothingSaved(): Promise<SavedAddressSettings | null> {
  return null;
}

let readServerSettings = _readNothingSaved;

/**
 * Reads the saved settings from the server behind the newest saved-settings
 * query, past every cache. Nothing is saved until a test makes a query.
 */
export async function readSettingsFromServer(): Promise<
  SavedAddressSettings | undefined
> {
  return (await readServerSettings()) ?? undefined;
}

/** Signs the test person in and lets them read the test dataset. */
function _authorizeTestLocationReads(): void {
  LocationReadScope.setDependenciesForTest({
    queryClient: TEST_QUERY_CLIENT,
    duckDbClient: { dropTableViewAndFile: vi.fn(async () => {}) },
    waitForPlatform: async () => {
      return "web";
    },
    isDesktop: () => {
      return false;
    },
  });
  if (LocationReadScope.getAuthenticatedUserId() !== TEST_USER_ID) {
    LocationReadScope.onAuthChange("SIGNED_IN", TEST_USER_ID);
  }
}

/**
 * The app's real saved-settings query, with only the reads behind it faked,
 * so authorization and `select` behave as they do in the app. Every read asks
 * `readSaved`, so a test can change or break what the server answers.
 */
export function makeSettingsQueryFromServer(
  readSaved: () => Promise<SavedAddressSettings | null>,
): CatalogQuery<DatasetGeocodingBinding.T | null> {
  readServerSettings = readSaved;
  _authorizeTestLocationReads();
  CatalogReads.setDependenciesForTest({
    queryClient: TEST_QUERY_CLIENT,
    waitForPlatform: async () => {
      return "web";
    },
    isOnline: () => {
      return true;
    },
    getDatasetById: async ({ id }) => {
      return makeCatalogTestDataset({ id, workspaceId: TEST_WORKSPACE_ID });
    },
    getGeocodingBindingByDatasetId: async () => {
      return (await readSaved()) ?? undefined;
    },
    assertMembershipFn: async () => {
      return TEST_USER_ID as User.Id;
    },
    assertRelationsFn: async ({ referencedDatasetIds }) => {
      return [...referencedDatasetIds] as Dataset.Id[];
    },
  });
  return CatalogReads.getGeocodingBindingQuery(TEST_DATASET_ID);
}

/** The app's real saved-settings query over a server that answers `saved`. */
export function makeSavedSettingsQuery(
  saved: SavedAddressSettings | null,
): CatalogQuery<DatasetGeocodingBinding.T | null> {
  return makeSettingsQueryFromServer(async () => {
    return saved;
  });
}

/**
 * Closes what a test rendered, signs the test person out, and forgets
 * everything read for them. Call it in `afterEach` of any test that reads
 * saved settings, with `makeSavedSettingsQuery` or through the flow's pages.
 */
export function resetFindLocationsTestState(): void {
  // A page still showing would read again as soon as its data is dropped.
  cleanup();
  readServerSettings = _readNothingSaved;
  CatalogReads.resetForTest();
  LocationReadScope.resetForTest();
  TEST_QUERY_CLIENT.clear();
}
