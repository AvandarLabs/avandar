/**
 * Unit and integration tests for `loadDatasetLocations` verifying that server
 * auth and privilege error codes (`42501`, `PGRST301`, `PGRST302`, `PGRST303`)
 * and status-only HTTP 401/403 denials abort the batch, halt siblings, and
 * revoke scope, while non-auth SQLSTATEs, HTTP 500/503, and transient errors
 * degrade locally.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  makeFoundLocationForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import {
  isLocationAuthDeniedError,
  LocationAuthDeniedError,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationSnapshots/LocationSnapshots";
import {
  BOUND_DATASET_ID,
  createDeferred,
  createLocationCatalogTestHarness,
  FAILED_DATASET_ID,
  makeSecondBoundDatasetFixture,
  SECOND_BOUND_DATASET_ID,
  spyConsoleForLeaks,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/__tests__/loadDatasetLocations.fixtures";
import { loadDatasetLocations } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import { UNREAD_LOCATIONS_STAMP } from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { LocationCatalogTestHarness } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/__tests__/loadDatasetLocations.fixtures";

const FATAL_SERVER_AUTH_CODES = [
  "42501",
  "PGRST301",
  "PGRST302",
  "PGRST303",
] as const;

let harness: LocationCatalogTestHarness;

beforeEach(() => {
  harness = createLocationCatalogTestHarness();
});

afterEach(async () => {
  await harness.cleanup();
});

function _makeCodedError(code: string): Error {
  return Object.assign(new Error(`Server denied request (${code})`), { code });
}

function _flushMacrotask(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function _makeTwoDatasetSetup() {
  const bindingOne = makeLocationSettingsForTest({
    datasetId: BOUND_DATASET_ID,
  });
  const secondFixture = makeSecondBoundDatasetFixture();
  const columns = [
    ...makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID }),
    ...secondFixture.columns,
  ];
  const rowOne = makeFoundLocationForTest({ datasetId: BOUND_DATASET_ID });
  return { bindingOne, secondFixture, columns, rowOne };
}

describe("loadDatasetLocations server auth and privilege aborts", () => {
  it.each(FATAL_SERVER_AUTH_CODES)(
    "aborts and halts pending siblings when binding read fails with %s",
    async (code) => {
      const logSpy = spyConsoleForLeaks();
      const { secondFixture, columns } = _makeTwoDatasetSetup();
      const deferredSibling = createDeferred<
        DatasetGeocodingBinding.T | undefined
      >();
      const deferredErroredSibling = createDeferred<
        DatasetGeocodingBinding.T | undefined
      >();
      harness.getBindingMock.mockImplementation(({ datasetId }) => {
        if (datasetId === BOUND_DATASET_ID) {
          return Promise.reject(_makeCodedError(code));
        }
        return datasetId === SECOND_BOUND_DATASET_ID
          ? deferredSibling.promise
          : deferredErroredSibling.promise;
      });
      const pending = loadDatasetLocations({
        tickets: {
          [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
          [SECOND_BOUND_DATASET_ID]: harness.captureTicket(
            SECOND_BOUND_DATASET_ID,
          ),
          [FAILED_DATASET_ID]: harness.captureTicket(FAILED_DATASET_ID),
        },
        columns,
      });
      pending.catch(() => {});
      await _flushMacrotask();
      deferredSibling.resolve(secondFixture.binding);
      deferredErroredSibling.reject(new Error("late transport failure"));
      await _flushMacrotask();
      await expect(pending).rejects.toMatchObject({ code });
      expect(harness.foundCalls).toEqual([]);
      expect(logSpy.getRecordedText()).toBe("");
    },
  );

  it.each(FATAL_SERVER_AUTH_CODES)(
    "aborts and halts pending siblings when found-locations read fails with %s",
    async (code) => {
      const logSpy = spyConsoleForLeaks();
      const { bindingOne, secondFixture, columns } = _makeTwoDatasetSetup();
      const deferredSibling = createDeferred<
        DatasetGeocodingBinding.T | undefined
      >();
      harness.getBindingMock.mockImplementation(({ datasetId }) => {
        return datasetId === BOUND_DATASET_ID
          ? Promise.resolve(bindingOne)
          : deferredSibling.promise;
      });
      harness.getFoundMock.mockImplementation(({ datasetId }) => {
        harness.foundCalls.push(datasetId);
        return Promise.reject(_makeCodedError(code));
      });
      const pending = loadDatasetLocations({
        tickets: {
          [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
          [SECOND_BOUND_DATASET_ID]: harness.captureTicket(
            SECOND_BOUND_DATASET_ID,
          ),
        },
        columns,
      });
      pending.catch(() => {});
      await _flushMacrotask();
      deferredSibling.resolve(secondFixture.binding);
      await _flushMacrotask();
      await expect(pending).rejects.toMatchObject({ code });
      expect(harness.foundCalls).toEqual([BOUND_DATASET_ID]);
      expect(logSpy.getRecordedText()).toBe("");
    },
  );

  it("degrades non-auth SQLSTATE 22P02 locally on binding and found reads", async () => {
    const { bindingOne, secondFixture, columns, rowOne } =
      _makeTwoDatasetSetup();
    harness.getBindingMock.mockImplementation(async ({ datasetId }) => {
      if (datasetId === BOUND_DATASET_ID) {
        return bindingOne;
      }
      throw _makeCodedError("22P02");
    });
    harness.getFoundMock.mockResolvedValue([rowOne]);
    const bindingDegraded = await loadDatasetLocations({
      tickets: {
        [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
        [SECOND_BOUND_DATASET_ID]: harness.captureTicket(
          SECOND_BOUND_DATASET_ID,
        ),
      },
      columns,
    });
    expect(bindingDegraded.stateByDatasetId).toEqual({
      [BOUND_DATASET_ID]: "ready",
      [SECOND_BOUND_DATASET_ID]: "unread-settings",
    });
    expect(bindingDegraded.locationJoinByDatasetId[BOUND_DATASET_ID]).toEqual(
      expect.objectContaining({ lookupRowCount: 1 }),
    );
    expect(
      bindingDegraded.bindingByDatasetId[SECOND_BOUND_DATASET_ID],
    ).toBeUndefined();

    harness.queryClient.clear();
    harness.getBindingMock.mockImplementation(async ({ datasetId }) => {
      return datasetId === BOUND_DATASET_ID
        ? bindingOne
        : secondFixture.binding;
    });
    harness.getFoundMock.mockImplementation(async ({ datasetId }) => {
      if (datasetId === BOUND_DATASET_ID) {
        return [rowOne];
      }
      throw _makeCodedError("22P02");
    });
    const foundDegraded = await loadDatasetLocations({
      tickets: {
        [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
        [SECOND_BOUND_DATASET_ID]: harness.captureTicket(
          SECOND_BOUND_DATASET_ID,
        ),
      },
      columns,
    });
    expect(foundDegraded.stateByDatasetId).toEqual({
      [BOUND_DATASET_ID]: "ready",
      [SECOND_BOUND_DATASET_ID]: "unread-rows",
    });
    expect(foundDegraded.bindingByDatasetId[SECOND_BOUND_DATASET_ID]).toEqual(
      secondFixture.binding,
    );
    expect(foundDegraded.stampByDatasetId[SECOND_BOUND_DATASET_ID]).toBe(
      UNREAD_LOCATIONS_STAMP,
    );
    expect(
      foundDegraded.locationJoinByDatasetId[SECOND_BOUND_DATASET_ID],
    ).toBeUndefined();
    expect(foundDegraded.locationJoinByDatasetId[BOUND_DATASET_ID]).toEqual(
      expect.objectContaining({ lookupRowCount: 1 }),
    );
  });

  it.each([
    { target: "binding" as const, status: 401 as const, path: "cold" as const },
    { target: "binding" as const, status: 403 as const, path: "cold" as const },
    { target: "found" as const, status: 401 as const, path: "cold" as const },
    { target: "found" as const, status: 403 as const, path: "cold" as const },
    { target: "binding" as const, status: 401 as const, path: "warm" as const },
    { target: "binding" as const, status: 403 as const, path: "warm" as const },
    { target: "found" as const, status: 401 as const, path: "warm" as const },
    { target: "found" as const, status: 403 as const, path: "warm" as const },
  ])(
    "aborts, halts siblings, and revokes scope on status-only HTTP $status during $target read ($path)",
    async ({ target, status, path }) => {
      const logSpy = spyConsoleForLeaks();
      const { bindingOne, secondFixture, columns, rowOne } =
        _makeTwoDatasetSetup();
      if (path === "warm") {
        harness.getBindingMock.mockResolvedValue(bindingOne);
        harness.getFoundMock.mockResolvedValue([rowOne]);
        const warm = await loadDatasetLocations({
          tickets: {
            [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
          },
          columns,
        });
        expect(warm.stateByDatasetId[BOUND_DATASET_ID]).toBe("ready");
        harness.foundCalls.length = 0;
        vi.spyOn(Date, "now").mockReturnValue(Date.now() + 7 * 60 * 1000);
      }
      const statusError = Object.assign(new Error(`HTTP ${status}`), {
        status,
      });
      const deferredSibling = createDeferred<
        DatasetGeocodingBinding.T | undefined
      >();
      harness.getBindingMock.mockImplementation(({ datasetId }) => {
        if (datasetId === BOUND_DATASET_ID) {
          return target === "binding"
            ? Promise.reject(statusError)
            : Promise.resolve(bindingOne);
        }
        return deferredSibling.promise;
      });
      harness.getFoundMock.mockImplementation(({ datasetId }) => {
        harness.foundCalls.push(datasetId);
        return target === "found"
          ? Promise.reject(statusError)
          : Promise.resolve([rowOne]);
      });
      const primaryTicket = harness.captureTicket(BOUND_DATASET_ID);
      const siblingTicket = harness.captureTicket(SECOND_BOUND_DATASET_ID);
      const genBefore = LocationReadScope.getSessionGeneration();
      const epochBefore = LocationReadScope.getDatasetEpoch(BOUND_DATASET_ID);
      const siblingEpoch = LocationReadScope.getDatasetEpoch(
        SECOND_BOUND_DATASET_ID,
      );
      const pending = loadDatasetLocations({
        tickets: {
          [BOUND_DATASET_ID]: primaryTicket,
          [SECOND_BOUND_DATASET_ID]: siblingTicket,
        },
        columns,
      });
      pending.catch(() => {});
      await _flushMacrotask();
      deferredSibling.resolve(secondFixture.binding);
      await _flushMacrotask();
      const thrown = await pending.catch((error: unknown) => {
        return error;
      });
      expect(isLocationAuthDeniedError(thrown)).toBe(true);
      expect(thrown).toBeInstanceOf(LocationAuthDeniedError);
      expect(thrown).toMatchObject({ status });
      expect(harness.foundCalls).toEqual(
        target === "binding" ? [] : [BOUND_DATASET_ID],
      );
      expect(logSpy.getRecordedText()).toBe("");
      expect(LocationReadScope.isCurrent(primaryTicket)).toBe(false);
      if (status === 401) {
        expect(LocationReadScope.getSessionGeneration()).toBeGreaterThan(
          genBefore,
        );
        expect(LocationReadScope.isCurrent(siblingTicket)).toBe(false);
      } else {
        expect(LocationReadScope.getSessionGeneration()).toBe(genBefore);
        expect(
          LocationReadScope.getDatasetEpoch(BOUND_DATASET_ID),
        ).toBeGreaterThan(epochBefore);
        expect(LocationReadScope.getDatasetEpoch(SECOND_BOUND_DATASET_ID)).toBe(
          siblingEpoch,
        );
      }
    },
  );

  it.each([
    {
      label: "HTTP 500 on binding read",
      target: "binding" as const,
      error: Object.assign(new Error("Internal Server Error"), { status: 500 }),
      expectedState: "unread-settings" as const,
    },
    {
      label: "HTTP 503 on found read",
      target: "found" as const,
      error: Object.assign(new Error("Service Unavailable"), { status: 503 }),
      expectedState: "unread-rows" as const,
    },
    {
      label: "transient ECONNRESET on found read",
      target: "found" as const,
      error: Object.assign(new Error("connection reset"), {
        code: "ECONNRESET",
      }),
      expectedState: "unread-rows" as const,
    },
  ])(
    "still degrades locally on $label",
    async ({ target, error, expectedState }) => {
      const { bindingOne, secondFixture, columns, rowOne } =
        _makeTwoDatasetSetup();
      harness.getBindingMock.mockImplementation(async ({ datasetId }) => {
        if (datasetId === BOUND_DATASET_ID) {
          return bindingOne;
        }
        if (target === "binding") {
          throw error;
        }
        return secondFixture.binding;
      });
      harness.getFoundMock.mockImplementation(async ({ datasetId }) => {
        if (datasetId === BOUND_DATASET_ID) {
          return [rowOne];
        }
        throw error;
      });
      const result = await loadDatasetLocations({
        tickets: {
          [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
          [SECOND_BOUND_DATASET_ID]: harness.captureTicket(
            SECOND_BOUND_DATASET_ID,
          ),
        },
        columns,
      });
      expect(result.stateByDatasetId).toEqual({
        [BOUND_DATASET_ID]: "ready",
        [SECOND_BOUND_DATASET_ID]: expectedState,
      });
    },
  );
});
