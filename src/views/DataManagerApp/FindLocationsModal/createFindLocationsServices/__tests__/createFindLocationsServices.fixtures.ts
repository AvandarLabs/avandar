/** An open Find locations window of a signed-in person, for service tests. */
import { QueryClient } from "@tanstack/react-query";
import { vi } from "vitest";
import {
  initJobTestSession,
  resetJobTestState,
} from "@/clients/jobs/BackgroundJobClient/__tests__/BackgroundJobClient.fixtures";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { makeSavedSettings } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  LOCATED_ID,
  OWNER_ID,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import { createFindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/createFindLocationsServices";
import type { User } from "$/models/User/User";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  FindLocationsServices,
  SavedAddressSettings,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/** Someone else who signs in on the same page. */
export const OTHER_USER_ID =
  "55555555-5555-4555-8555-555555555555" as User.Id;

/** The settings a person agrees to, for the dataset the window is open for. */
export const WINDOW_DRAFT = {
  datasetId: LOCATED_ID,
  addressColumnIds: makeSavedSettings().addressColumnIds,
  countryCode: "pe",
  language: "en",
} as const satisfies Parameters<FindLocationsServices["saveSettings"]>[0];

/** What saving `WINDOW_DRAFT` returns. */
export function makeWindowSettings(
  overrides: Partial<SavedAddressSettings> = {},
): SavedAddressSettings {
  return makeSavedSettings({
    datasetId: LOCATED_ID,
    workspaceId: WORKSPACE_ID,
    consentedBy: OWNER_ID,
    ...overrides,
  });
}

/** One open window, as `openTestWindow` returns it. */
export type TestWindow = {
  services: FindLocationsServices;
  queryClient: QueryClient;
  ticket: JobTicket;
  closeWindow: () => void;
};

/** Signs the person in and opens the window for their dataset. */
export async function openTestWindow(
  session: Parameters<typeof initJobTestSession>[0] = {},
): Promise<TestWindow> {
  LocationReadScope.onAuthChange("SIGNED_IN", OWNER_ID);
  const ticket = await initJobTestSession({
    fetchImpl: vi.fn<typeof fetch>(),
    ...session,
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const windowController = new AbortController();
  return {
    services: createFindLocationsServices({
      datasetId: LOCATED_ID,
      workspaceId: WORKSPACE_ID,
      ticket,
      signal: windowController.signal,
      queryClient,
    }),
    queryClient,
    ticket,
    closeWindow: () => {
      windowController.abort();
    },
  };
}

/** Undoes everything `openTestWindow` and the window's calls left behind. */
export function resetTestWindow(): void {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetJobTestState();
  WatchedBackgroundJobsStore.__resetForTests();
  CatalogReads.resetForTest();
  LocationReadScope.resetForTest();
}
