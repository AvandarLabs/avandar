/**
 * Mocks, setup and readers shared by the `useMissingLocationCount` tests. The
 * settings, the columns and the count are real queries on one client. Only what
 * they ask the server and the query engine is faked.
 */

import { isDefined } from "@avandar/utils";
import { QueryClientProvider } from "@tanstack/react-query";
import { expect, vi } from "vitest";
import { LOCATED_USER_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createCatalogReadsTestHarness,
  createDeferred,
  makeCatalogTestDataset,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { LocationSnapshots } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import { getDatasetLocationColumns } from "@/clients/qetl/QueryMediator/datasetLocations/getDatasetLocationColumns/getDatasetLocationColumns";
import { useMissingLocationCount } from "@/hooks/datasets/useMissingLocationCount/useMissingLocationCount";
import { act, cleanup, renderHook, waitFor } from "@/test-utils";
import {
  createGeocodingBindingFixture,
  GEOCODING_BINDING_FIXTURE_IDS,
} from "@/test-utils/createGeocodingBindingFixture";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type {
  CatalogReadsDeferred,
  CatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import type { LocationSnapshotProof } from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import type { CollectAddressChainsResult } from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { MissingLocationCount } from "@/hooks/datasets/useMissingLocationCount/useMissingLocationCount";
import type { QueryState } from "@tanstack/react-query";
import type { RenderHookResult } from "@testing-library/react";
import type { ReactNode } from "react";

/** The IDs in the location settings the dataset starts with. */
export const IDS = GEOCODING_BINDING_FIXTURE_IDS;
/** The dataset whose addresses are counted. */
export const DATASET_ID = IDS.datasetId as Dataset.Id;
/** Another located dataset in the same workspace. */
export const OTHER_DATASET_ID =
  "9e8d7c6b-5a49-4382-9716-253443526170" as Dataset.Id;
/** The workspace the dataset is in. */
export const WORKSPACE_ID = IDS.workspaceId as Workspace.Id;
/** A workspace without the dataset. */
export const OTHER_WORKSPACE_ID =
  "8a9b0c1d-2e3f-4a5b-9c6d-7e8f90a1b2c3" as Workspace.Id;
const OTHER_USER_ID = "00000000-0000-4000-8000-000000000002" as User.Id;
/** A column no location settings name. */
export const OTHER_COLUMN_ID = "4c5d6e7f-8091-4a02-8d3e-5f6071829304";

const OWNER_IDS = {
  datasetId: DATASET_ID as string,
  workspaceId: WORKSPACE_ID as string,
};

/** The most specific address column. */
export const STREET_COLUMN = {
  ...OWNER_IDS,
  /** The column's ID. */
  id: IDS.streetColumnId as string,
  /** The name people see. */
  name: "Street address",
  /** The name in the dataset's source. */
  originalName: "street_address",
};
/** The less specific address column. */
export const DISTRICT_COLUMN = {
  ...OWNER_IDS,
  /** The column's ID. */
  id: IDS.districtColumnId as string,
  /** The name people see. */
  name: "District",
  /** The name in the dataset's source. */
  originalName: "district",
};
/** The columns that found locations are shown in, added with the settings. */
export const OUTPUT_COLUMNS = [
  { ...OWNER_IDS, id: IDS.latitudeColumnId as string, name: "Latitude" },
  { ...OWNER_IDS, id: IDS.longitudeColumnId as string, name: "Longitude" },
  { ...OWNER_IDS, id: IDS.matchColumnId as string, name: "Location match" },
].map((column) => {
  return { ...column, originalName: column.name };
});
/** Every column of a dataset whose locations were set up. */
export const ALL_COLUMNS = [DISTRICT_COLUMN, STREET_COLUMN, ...OUTPUT_COLUMNS];

/** What every cached column list is under. */
export const COLUMNS_KEY = ["DatasetColumnClient"];

/** What outdates the settings while the person keeps the same access. */
export const SETTINGS_RETIREMENTS: ReadonlyArray<[string, () => void]> = [
  [
    "the connection comes back",
    () => {
      LocationReadScope.onReconnect();
    },
  ],
  [
    "the desktop copy is refreshed",
    () => {
      LocationReadScope.onAuthChange("TOKEN_REFRESHED", LOCATED_USER_ID, {
        mirrorRefreshed: true,
      });
    },
  ],
];

/** The ways a person can lose a dataset while its page stays open. */
export const ACCESS_ENDINGS: ReadonlyArray<[string, () => void]> = [
  [
    "the person signs out offline",
    () => {
      LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
    },
  ],
  [
    "another person signs in",
    () => {
      LocationReadScope.onAuthChange("SIGNED_IN", OTHER_USER_ID);
    },
  ],
  [
    "access to the dataset ends",
    () => {
      LocationReadScope.revoke(DATASET_ID);
    },
  ],
  [
    "access to the workspace ends",
    () => {
      LocationReadScope.revokeWorkspace(WORKSPACE_ID);
    },
  ],
];

/** The mounted hook, and each different count it ever showed, in order. */
type CountView = RenderHookResult<MissingLocationCount, unknown> & {
  shownCounts: number[];
};

/** What the mocked modules answer with. */
const { mocks } = vi.hoisted(() => {
  return {
    mocks: {
      workspaceId: "",
      getColumns: vi.fn(),
      collectAddressChains: vi.fn(),
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: mocks.workspaceId };
    },
  };
});

// A real query, so whatever outdates the cached columns outdates these too.
vi.mock("@/clients/datasets/DatasetColumnClient", async () => {
  const { useQuery } = await import("@avandar/query-hooks");
  const getAllKey = (params?: unknown) => {
    return params === undefined
      ? ["DatasetColumnClient", "getAll"]
      : ["DatasetColumnClient", "getAll", params];
  };
  return {
    DatasetColumnClient: {
      QueryKeys: { getAll: getAllKey },
      useGetAll: (params: unknown) => {
        return useQuery({
          queryKey: getAllKey(params),
          queryFn: () => {
            return mocks.getColumns(params);
          },
        });
      },
    },
  };
});

vi.mock("@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession", () => {
  return {
    WorkspaceQuerySession: {
      collectAddressChains: mocks.collectAddressChains,
    },
  };
});

let harness: CatalogReadsTestHarness;

/** What collecting addresses answers when this many are missing. */
export function makeCollected(
  missingAddressCount: number,
): CollectAddressChainsResult {
  return {
    chains: [],
    rowCountByAddressKey: {},
    rowCount: 120,
    distinctAddressCount: 93,
    missingAddressCount,
  };
}

function _wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={harness.queryClient}>
      {children}
    </QueryClientProvider>
  );
}

/** Mounts the hook and records each different count it ever showed. */
export function renderCount(): CountView {
  const shownCounts: number[] = [];
  const view = renderHook(
    () => {
      const count = useMissingLocationCount(DATASET_ID);
      if (count.missingAddressCount !== shownCounts.at(-1)) {
        shownCounts.push(count.missingAddressCount);
      }
      return count;
    },
    { wrapper: _wrapper },
  );
  return { ...view, shownCounts };
}

/** Mounts the hook and waits until it shows the 37 addresses it counted. */
export async function renderCounted(): Promise<CountView> {
  const view = renderCount();
  await waitFor(() => {
    expect(view.result.current.missingAddressCount).toBe(37);
  });
  view.shownCounts.length = 0;
  return view;
}

/** Mounts the hook, and holds its first count until the caller answers it. */
export async function renderCounting(): Promise<
  CountView & { firstCount: CatalogReadsDeferred<CollectAddressChainsResult> }
> {
  const firstCount = createDeferred<CollectAddressChainsResult>();
  mocks.collectAddressChains.mockReturnValueOnce(firstCount.promise);
  const view = renderCount();
  await waitForCollections(1);
  return { ...view, firstCount };
}

/** Waits until addresses were collected this many times. */
export async function waitForCollections(times: number): Promise<void> {
  await waitFor(() => {
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(times);
  });
}

/** Reads the settings and found locations as a count does, and as it can. */
export async function readLocations(): Promise<void> {
  const ticket = LocationReadScope.capture({
    userId: LOCATED_USER_ID,
    workspaceId: WORKSPACE_ID,
    datasetId: DATASET_ID,
    platform: "web",
  });
  const binding = await CatalogReads.readGeocodingBinding(ticket);
  await CatalogReads.readFoundLocationsWithProof(ticket, binding);
}

type Collected = CollectAddressChainsResult;

/**
 * Collects as the real collector does for a source of this many addresses: it
 * reads the found locations, subtracts them, and says which read it used.
 */
export async function collectFromFoundLocations(
  sourceAddressCount = 40,
): Promise<Collected> {
  // The real collector authorizes the read before it asks for the settings.
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  const ticket = LocationReadScope.capture({
    userId: LOCATED_USER_ID,
    workspaceId: WORKSPACE_ID,
    datasetId: DATASET_ID,
    platform: "web",
  });
  const binding = await CatalogReads.readGeocodingBinding(ticket);
  const { rows, proof } = await CatalogReads.readFoundLocationsWithProof(
    ticket,
    binding,
  );
  return {
    ...makeCollected(sourceAddressCount - rows.length),
    foundEpoch: proof?.foundEpoch,
  };
}

/**
 * Counts from the column list the query engine caches, by its own rule: it
 * calls all 93 addresses missing when the list lacks a column the settings
 * name, and 37 otherwise.
 */
export async function collectFromCachedColumns(): Promise<Collected> {
  const columns = await CatalogReads.readDatasetColumns([DATASET_ID], {
    allowStaleFallback: false,
  });
  const binding = createGeocodingBindingFixture();
  const areLocationsReadable =
    getDatasetLocationColumns({ binding, columns: columns ?? [] }) !==
    undefined;
  return makeCollected(areLocationsReadable ? 37 : 93);
}

/** Every count in the cache, whether or not anything can still show it. */
export function getCachedCounts(): unknown[] {
  return harness.queryClient
    .getQueryCache()
    .findAll({ queryKey: ["DatasetQueryClient", "locationCounts"] })
    .map(({ state }) => {
      return state.data;
    })
    .filter(isDefined);
}

/** Lets everything already answered, and what it starts, reach the hook. */
export async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
  });
}

/** The cached settings query's state. */
export function getSettingsState(): QueryState | undefined {
  const { queryKey } = CatalogReads.getGeocodingBindingQuery(DATASET_ID);
  return harness.queryClient.getQueryState(queryKey);
}

/** What the cache vouches for about the settings. Throws without any. */
export function getSettingsProof(): LocationSnapshotProof {
  const { queryKey } = CatalogReads.getGeocodingBindingQuery(DATASET_ID);
  const query = harness.queryClient.getQueryCache().find({ queryKey });
  const proof =
    query === undefined ? undefined : LocationSnapshots.getProof(query);
  if (proof === undefined) {
    throw new Error("Expected verified location settings");
  }
  return proof;
}

/** Waits until the settings were read and reached the hook. */
export async function waitForSettings(): Promise<void> {
  await waitFor(() => {
    expect(getSettingsState()?.status).toBe("success");
  });
  await settle();
}

/** Starts a signed-in session whose dataset has settings and both columns. */
export function setUpCountTest(): CatalogReadsTestHarness {
  mocks.workspaceId = WORKSPACE_ID;
  mocks.getColumns.mockReset();
  mocks.getColumns.mockResolvedValue(ALL_COLUMNS);
  mocks.collectAddressChains.mockReset();
  mocks.collectAddressChains.mockResolvedValue(makeCollected(37));
  harness = createCatalogReadsTestHarness();
  harness.getDatasetByIdMock.mockResolvedValue(
    makeCatalogTestDataset({ id: DATASET_ID, workspaceId: WORKSPACE_ID }),
  );
  harness.getBindingMock.mockResolvedValue(createGeocodingBindingFixture());
  harness.getFoundMock.mockResolvedValue([]);
  CatalogReads.setDependenciesForTest({ getDatasetColumns: mocks.getColumns });
  return harness;
}

/** Unmounts the hook before anything it reads is reset. */
export async function tearDownCountTest(): Promise<void> {
  cleanup();
  await teardownCatalogReadsTestHarness(harness.queryClient);
}

export { mocks };
