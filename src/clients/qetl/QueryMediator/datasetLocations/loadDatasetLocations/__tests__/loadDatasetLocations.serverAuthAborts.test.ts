/**
 * Unit and integration tests for `loadDatasetLocations` verifying that server
 * auth and privilege error codes (`42501`, `PGRST301`, `PGRST302`, `PGRST303`)
 * abort the batch and halt siblings, while non-auth SQLSTATEs degrade locally.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  makeFoundLocationForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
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

describe("loadDatasetLocations server auth and privilege aborts", () => {
  it.each(FATAL_SERVER_AUTH_CODES)(
    "aborts and halts pending siblings when binding read fails with %s",
    async (code) => {
      const logSpy = spyConsoleForLeaks();
      const secondFixture = makeSecondBoundDatasetFixture();
      const columns = [
        ...makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID }),
        ...secondFixture.columns,
      ];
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
        if (datasetId === SECOND_BOUND_DATASET_ID) {
          return deferredSibling.promise;
        }
        return deferredErroredSibling.promise;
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
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
      deferredSibling.resolve(secondFixture.binding);
      deferredErroredSibling.reject(new Error("late transport failure"));
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });

      await expect(pending).rejects.toMatchObject({ code });
      expect(harness.foundCalls).toEqual([]);
      expect(logSpy.getRecordedText()).toBe("");
    },
  );

  it.each(FATAL_SERVER_AUTH_CODES)(
    "aborts and halts pending siblings when found-locations read fails with %s",
    async (code) => {
      const logSpy = spyConsoleForLeaks();
      const bindingOne = makeLocationSettingsForTest({
        datasetId: BOUND_DATASET_ID,
      });
      const secondFixture = makeSecondBoundDatasetFixture();
      const columns = [
        ...makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID }),
        ...secondFixture.columns,
      ];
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
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });
      deferredSibling.resolve(secondFixture.binding);
      await new Promise((resolve) => {
        setTimeout(resolve, 0);
      });

      await expect(pending).rejects.toMatchObject({ code });
      expect(harness.foundCalls).toEqual([BOUND_DATASET_ID]);
      expect(logSpy.getRecordedText()).toBe("");
    },
  );

  it("degrades non-auth SQLSTATE 22P02 locally on binding and found reads", async () => {
    const bindingOne = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    const secondFixture = makeSecondBoundDatasetFixture();
    const columns = [
      ...makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID }),
      ...secondFixture.columns,
    ];
    const rowOne = makeFoundLocationForTest({ datasetId: BOUND_DATASET_ID });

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
});
