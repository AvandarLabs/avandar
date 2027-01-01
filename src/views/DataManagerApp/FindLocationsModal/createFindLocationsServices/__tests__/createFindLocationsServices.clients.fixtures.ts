/** The clients behind an open window, its calls, and what ends them. */
import { vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { APIClient } from "@/clients/APIClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodingAllowanceClient } from "@/clients/datasets/GeocodingAllowanceClient/GeocodingAllowanceClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
import {
  makeCandidate,
  TEST_COLUMNS,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { collectFromTestRows } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import {
  LOCATED_ID,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import {
  makeWindowSettings,
  OTHER_USER_ID,
  WINDOW_DRAFT,
} from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/__tests__/createFindLocationsServices.fixtures";
import type { TestWindow } from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/__tests__/createFindLocationsServices.fixtures";
import type { FindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";
import type { MockInstance } from "vitest";

/** One address search. */
export const SEARCH = {
  /** What is looked up. */
  text: "San Isidro, Lima, Peru",
  /** The country it is in. */
  countryCode: "pe",
  /** The language of the matches. */
  language: "en",
};
/** One request for the addresses of a run. */
export const COLLECT = {
  /** The workspace of the dataset. */
  workspaceId: WORKSPACE_ID,
  /** The dataset whose rows are read. */
  datasetId: LOCATED_ID,
  /** The address columns, most specific first. */
  addressColumnOriginalNames: ["street", "district", "city"],
  /** The country added to each address. */
  countryName: "Peru",
  /** Whether addresses already found are left out. */
  onlyMissing: false,
};

/** A spy on each client behind the window. */
export type ClientSpies = {
  columns: MockInstance<typeof DatasetColumnClient.getAll>;
  settings: MockInstance<typeof DatasetGeocodingBindingClient.getByDatasetId>;
  allowance: MockInstance<typeof GeocodingAllowanceClient.get>;
  chains: MockInstance<typeof WorkspaceQuerySession.collectAddressChains>;
  save: MockInstance<typeof DatasetGeocodingBindingClient.save>;
  search: MockInstance<typeof APIClient.post>;
};

/** Every client call behind the window, answering until a test changes it. */
export function spyOnClients(): ClientSpies {
  return {
    columns: vi
      .spyOn(DatasetColumnClient, "getAll")
      .mockImplementation(async () => {
        return [...TEST_COLUMNS];
      }),
    settings: vi
      .spyOn(DatasetGeocodingBindingClient, "getByDatasetId")
      .mockImplementation(async () => {
        return makeWindowSettings();
      }),
    allowance: vi
      .spyOn(GeocodingAllowanceClient, "get")
      .mockImplementation(async () => {
        return { monthlyAllowance: 500, usedThisMonth: 1, remaining: 499 };
      }),
    chains: vi
      .spyOn(WorkspaceQuerySession, "collectAddressChains")
      .mockImplementation(async (options) => {
        return collectFromTestRows(options);
      }),
    save: vi
      .spyOn(DatasetGeocodingBindingClient, "save")
      .mockImplementation(async () => {
        return makeWindowSettings();
      }),
    search: vi.spyOn(APIClient, "post").mockImplementation(async () => {
      // The client is generic over every route, so no one answer fits.
      return { candidates: [makeCandidate({ text: SEARCH.text })] } as never;
    }),
  };
}

/** The name of one client behind the window. */
export type ClientName = keyof ClientSpies;

/** Each call of the window that reaches a client, by that client. */
export const CALLS: Record<
  ClientName,
  (services: FindLocationsServices) => Promise<unknown>
> = {
  columns: (services) => {
    return services.getDatasetColumns({ datasetId: LOCATED_ID });
  },
  settings: (services) => {
    return services.readSavedSettings();
  },
  allowance: (services) => {
    return services.getAllowance({ workspaceId: WORKSPACE_ID });
  },
  chains: (services) => {
    return services.collectAddressChains(COLLECT);
  },
  save: (services) => {
    return services.saveSettings(WINDOW_DRAFT);
  },
  search: (services) => {
    return services.searchAddress(SEARCH);
  },
};
/** The name of every client behind the window. */
export const CALL_NAMES = Object.keys(CALLS) as ClientName[];

/** What can end the window's right to ask while it is open. */
export const ENDINGS: Record<string, (testWindow: TestWindow) => void> = {
  "another person signed in": () => {
    LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID);
    JobSession.observe("SIGNED_IN", OTHER_USER_ID);
  },
  "another sign-in began": () => {
    JobSession.beginTransition();
  },
  "the person signed out": () => {
    LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    JobSession.observe("SIGNED_OUT", undefined);
  },
  "access to the dataset was lost": () => {
    LocationReadScope.revoke(LOCATED_ID);
  },
  "access to the workspace was lost": () => {
    LocationReadScope.revokeWorkspace(WORKSPACE_ID);
  },
};
