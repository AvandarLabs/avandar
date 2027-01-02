/**
 * Integration tests for mounted location queries, the column catalog, and the
 * query loads that share their requests, when the server refuses a read.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocationAuthDeniedError } from "@/clients/datasets/GeocodedAddressClient/LocationAuthDeniedError";
import {
  LOCATED_DATASET_ID,
  makeFoundLocationForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  harness,
  getColumnsMock,
  PAST_FRESHNESS_MS,
  setUpDeniedReads,
  tearDownDeniedReads,
  loadForQuery,
  readSettingsQuery,
  readFoundLocationsQuery,
  readColumns,
  getRequestMock,
  makeHttpError,
  settle,
  flushMacrotask,
  refreshToken,
  mountSettingsQuery,
  mountFoundLocationsQuery,
} from "@/clients/qetl/QueryMediator/__tests__/deniedLocationReads.fixtures";
import {
  captureCatalogTestTicket,
  createDeferred,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { createScopeLinkedQuerySignal } from "@/clients/qetl/QueryMediator/scopeLinkedQuerySignal";

// Registers the fixture's module mocks before any import above loads a client.
await vi.hoisted(async () => {
  await import("./deniedLocationReads.fixtures");
});

beforeEach(setUpDeniedReads);

afterEach(tearDownDeniedReads);

describe("a query load that shares a mounted query's pending request", () => {
  it.each([
    { refused: "settings", status: 401, mount: mountSettingsQuery },
    { refused: "settings", status: 403, mount: mountSettingsQuery },
    { refused: "found", status: 401, mount: mountFoundLocationsQuery },
    { refused: "found", status: 403, mount: mountFoundLocationsQuery },
  ] as const)(
    "fails with the server's $status to the $refused request",
    async ({ refused, status, mount }) => {
      const requestMock = getRequestMock(refused);
      const answer = createDeferred<never>();
      requestMock.mockReturnValue(answer.promise);
      const { unmount } = mount();
      await vi.waitFor(() => {
        expect(requestMock).toHaveBeenCalled();
      });

      const outcome = settle(loadForQuery());
      await flushMacrotask();
      answer.reject(makeHttpError(status));

      const error = await outcome;
      expect(error).toBeInstanceOf(LocationAuthDeniedError);
      expect(error).toMatchObject({ status });
      expect(requestMock).toHaveBeenCalledTimes(1);
      unmount();
    },
  );

  it.each([
    { refused: "settings", mount: mountSettingsQuery },
    { refused: "found", mount: mountFoundLocationsQuery },
  ] as const)(
    "leaves the mounted $refused query failed, not loading, when its own request is refused",
    async ({ refused, mount }) => {
      const { observer, unmount } = mount();
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toBeDefined();
      });
      vi.spyOn(Date, "now").mockReturnValue(Date.now() + PAST_FRESHNESS_MS);
      getRequestMock(refused).mockRejectedValue(makeHttpError(403));

      await settle(loadForQuery());

      expect(observer.getCurrentResult()).toMatchObject({
        isError: true,
        data: undefined,
        fetchStatus: "idle",
      });
      unmount();
    },
  );
});

describe("the column catalog refused by the server", () => {
  it.each([401, 403])(
    "answers nothing instead of kept columns on %s",
    async (status) => {
      await readColumns();
      await harness.queryClient.invalidateQueries();
      getColumnsMock.mockRejectedValue(makeHttpError(status));

      expect(await readColumns()).toBeUndefined();
    },
  );
});

describe("mounted location queries refused by the server", () => {
  it.each([
    { refused: "settings", status: 401, mount: mountSettingsQuery },
    { refused: "settings", status: 403, mount: mountSettingsQuery },
    { refused: "dataset", status: 403, mount: mountSettingsQuery },
    { refused: "found", status: 401, mount: mountFoundLocationsQuery },
    { refused: "found", status: 403, mount: mountFoundLocationsQuery },
    { refused: "settings", status: 403, mount: mountFoundLocationsQuery },
  ] as const)(
    "shows a failure, not endless loading, on $status to the $refused request",
    async ({ refused, status, mount }) => {
      const ticket = captureCatalogTestTicket();
      getRequestMock(refused).mockRejectedValue(makeHttpError(status));
      const { observer, unmount } = mount();

      await vi.waitFor(() => {
        expect(LocationReadScope.isCurrent(ticket)).toBe(false);
        expect(observer.getCurrentResult()).toMatchObject({
          isError: true,
          data: undefined,
          fetchStatus: "idle",
        });
      });
      unmount();
    },
  );

  it("reloads refused settings once the same session refreshes", async () => {
    harness.getBindingMock.mockRejectedValueOnce(makeHttpError(401));
    const { observer, unmount } = mountSettingsQuery();
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().isError).toBe(true);
    });

    refreshToken();

    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toEqual(
        makeLocationSettingsForTest({ datasetId: LOCATED_DATASET_ID }),
      );
    });
    unmount();
  });

  it("reloads refused found locations once the same session refreshes", async () => {
    harness.getFoundMock.mockRejectedValueOnce(makeHttpError(401));
    const { observer, unmount } = mountFoundLocationsQuery();
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().isError).toBe(true);
    });

    refreshToken();

    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toEqual([
        makeFoundLocationForTest({ datasetId: LOCATED_DATASET_ID }),
      ]);
    });
    unmount();
  });

  it("withholds mounted settings when the found locations are refused", async () => {
    const { observer, unmount } = mountSettingsQuery();
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toBeDefined();
    });
    harness.getFoundMock.mockRejectedValue(makeHttpError(403));

    await settle(readFoundLocationsQuery());

    expect(observer.getCurrentResult().data).toBeUndefined();
    unmount();
  });

  it("stops a running query of the dataset when mounted settings are refused", async () => {
    const { signal, cleanup } = createScopeLinkedQuerySignal({
      ticketsByDatasetId: { [LOCATED_DATASET_ID]: captureCatalogTestTicket() },
    });
    harness.getBindingMock.mockRejectedValue(makeHttpError(403));

    await settle(readSettingsQuery());

    expect(signal?.aborted).toBe(true);
    cleanup();
  });
});
