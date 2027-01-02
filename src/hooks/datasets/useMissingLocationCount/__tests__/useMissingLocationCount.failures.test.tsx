/** What a count that fails leaves behind for the rest of the page. */
import { where } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { LOCATED_USER_ID } from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { createDeferred } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import {
  LocationReadScope,
  LocationReadScopeError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  DATASET_ID,
  makeCollected,
  mocks,
  renderCount,
  renderCounted,
  settle,
  setUpCountTest,
  tearDownCountTest,
  waitForCollections,
  WORKSPACE_ID,
} from "@/hooks/datasets/useMissingLocationCount/__tests__/useMissingLocationCount.fixtures";
import { refreshLocatedDataset } from "@/lib/datasetLocations/refreshLocatedDataset/refreshLocatedDataset";
import { act, waitFor } from "@/test-utils";
import {
  showQuery,
  signInForJobs,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

const NO_COUNT = { missingAddressCount: 0, isLoading: false };
const MISSING_HEADER_ERROR = new Error("Made-up missing header");

let harness: CatalogReadsTestHarness;

beforeEach(() => {
  harness = setUpCountTest();
});

afterEach(async () => {
  await tearDownCountTest();
  JobSession.__resetForTests();
  JobTransport.__resetForTests();
  vi.restoreAllMocks();
});

/** Mounts the hook for a dataset whose addresses cannot be counted. */
async function _renderFailedCount() {
  mocks.collectAddressChains.mockRejectedValue(MISSING_HEADER_ERROR);
  const view = renderCount();
  await waitForCollections(1);
  await settle();
  expect(view.result.current).toEqual(NO_COUNT);
  return view;
}

/** Lets the signed-in person read the dataset whenever a refresh asks. */
function _allowDatasetRead(): void {
  vi.spyOn(LocationReadScope, "authorizeDatasetRead").mockImplementation(
    async () => {
      return LocationReadScope.capture({
        userId: LOCATED_USER_ID,
        workspaceId: WORKSPACE_ID,
        datasetId: DATASET_ID,
        platform: "web",
      });
    },
  );
}

/** Shows another list of the dataset's columns, first read at once. */
function _showOtherColumnList(readAgain: () => Promise<string>) {
  return showQuery({
    queryClient: harness.queryClient,
    queryKey: DatasetColumnClient.QueryKeys.getAll(
      where("dataset_id", "eq", DATASET_ID),
    ),
    read: async (readCount) => {
      return readCount === 1 ? "read 1" : await readAgain();
    },
  });
}

/** The errors that counts were left with. */
function _getCountErrors(): unknown[] {
  return harness.queryClient
    .getQueryCache()
    .findAll({ queryKey: ["DatasetQueryClient", "locationCounts"] })
    .flatMap(({ state }) => {
      return state.status === "error" ? [state.error] : [];
    });
}

describe("useMissingLocationCount when a count fails during a refresh", () => {
  it.each([
    { before: "the count had failed before", renderBefore: _renderFailedCount },
    { before: "the count had worked before", renderBefore: renderCounted },
  ])(
    "lets the refresh finish though another column list answers later, when $before",
    async ({ renderBefore }) => {
      const ticket = await signInForJobs(LOCATED_USER_ID);
      _allowDatasetRead();
      const { result } = await renderBefore();
      mocks.collectAddressChains.mockRejectedValue(MISSING_HEADER_ERROR);
      const laterColumns = createDeferred<string>();
      const { queryFn } = _showOtherColumnList(() => {
        return laterColumns.promise;
      });
      await settle();
      mocks.collectAddressChains.mockClear();

      const onFinished = vi.fn();
      const onFailed = vi.fn();
      act(() => {
        void refreshLocatedDataset(harness.queryClient, {
          datasetId: DATASET_ID,
          workspaceId: WORKSPACE_ID,
          ticket,
        }).then(onFinished, onFailed);
      });
      // The count for the settings read again fails before that list answers.
      await waitFor(() => {
        expect(queryFn).toHaveBeenCalledTimes(2);
      });
      await settle();
      expect(mocks.collectAddressChains).toHaveBeenCalled();
      expect(onFinished).not.toHaveBeenCalled();
      await act(async () => {
        laterColumns.resolve("read 2");
      });
      await settle();

      expect(onFailed).not.toHaveBeenCalled();
      expect(onFinished).toHaveBeenCalledTimes(1);
      expect(result.current).toEqual(NO_COUNT);
    },
  );
});

describe("useMissingLocationCount after a count failed", () => {
  it("counts again once the page is opened again", async () => {
    const { unmount } = await _renderFailedCount();
    unmount();
    mocks.collectAddressChains.mockResolvedValue(makeCollected(5));

    const { result } = renderCount();

    await waitFor(() => {
      expect(result.current).toEqual({
        missingAddressCount: 5,
        isLoading: false,
      });
    });
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(2);
  });

  it.each([
    {
      what: "access that was refused",
      error: new WorkspaceRelationsDeniedError({
        workspaceId: WORKSPACE_ID,
        deniedDatasetIds: [DATASET_ID],
      }),
      collectionCount: 1,
    },
    {
      what: "locations that were replaced during every try",
      error: new LocationReadScopeError("dataset-epoch-mismatch"),
      collectionCount: 4,
    },
    {
      what: "a session that ended",
      error: new LocationReadScopeError("session-generation-mismatch"),
      collectionCount: 1,
    },
  ])("stays failed over $what", async ({ error, collectionCount }) => {
    mocks.collectAddressChains.mockRejectedValue(error);

    const { result } = renderCount();
    await waitForCollections(collectionCount);
    await settle();

    expect(result.current).toEqual(NO_COUNT);
    expect(mocks.collectAddressChains).toHaveBeenCalledTimes(collectionCount);
    expect(_getCountErrors()).toEqual([error]);
  });
});
