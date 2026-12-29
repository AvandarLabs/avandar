/**
 * Unit and integration tests for `loadDatasetLocations` covering bound unread
 * rows, retry recovery, invalid rows, invalidation without stale fallback,
 * bound-to-unbound transitions, and independent multi-dataset recovery.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import {
  FOUND_LOCATION_ID,
  makeFoundLocationForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  BOUND_DATASET_ID,
  createLocationCatalogTestHarness,
  makeSecondBoundDatasetFixture,
  SECOND_BOUND_DATASET_ID,
  spyConsoleForLeaks,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/__tests__/loadDatasetLocations.fixtures";
import { loadDatasetLocations } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import {
  LocationLookup,
  UNREAD_LOCATIONS_STAMP,
} from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import type { GeocodedAddress } from "$/models/datasets/GeocodedAddress/GeocodedAddress";
import type { LocationCatalogTestHarness } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/__tests__/loadDatasetLocations.fixtures";

const SECOND_FOUND_ID =
  "55555555-5555-4555-8555-555555555502" as GeocodedAddress.Id;

let harness: LocationCatalogTestHarness;

beforeEach(() => {
  harness = createLocationCatalogTestHarness();
});

afterEach(async () => {
  await harness.cleanup();
});

describe("loadDatasetLocations row degradation and recovery", () => {
  it("returns UNREAD_LOCATIONS_STAMP without join on row failure, then new stamp and full join on retry", async () => {
    const binding = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    const columns = makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID });
    const rowA = makeFoundLocationForTest({ datasetId: BOUND_DATASET_ID });
    const rowB = makeFoundLocationForTest({
      id: SECOND_FOUND_ID,
      datasetId: BOUND_DATASET_ID,
      addressKey: "10 downing st, london",
      addressText: "10 Downing St, London",
    });
    harness.getBindingMock.mockResolvedValue(binding);
    harness.getFoundMock
      .mockRejectedValueOnce(new Error("page 2 transport failure"))
      .mockResolvedValueOnce([rowA, rowB]);

    const degraded = await loadDatasetLocations({
      tickets: { [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID) },
      columns,
    });

    expect(degraded.stateByDatasetId[BOUND_DATASET_ID]).toBe("unread-rows");
    expect(degraded.bindingByDatasetId[BOUND_DATASET_ID]).toEqual(binding);
    expect(degraded.stampByDatasetId[BOUND_DATASET_ID]).toBe(
      UNREAD_LOCATIONS_STAMP,
    );
    expect(degraded.locationJoinByDatasetId[BOUND_DATASET_ID]).toBeUndefined();

    const recovered = await loadDatasetLocations({
      tickets: { [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID) },
      columns,
    });

    expect(recovered.stateByDatasetId[BOUND_DATASET_ID]).toBe("ready");
    expect(recovered.stampByDatasetId[BOUND_DATASET_ID]).not.toBe(
      UNREAD_LOCATIONS_STAMP,
    );
    expect(recovered.locationJoinByDatasetId[BOUND_DATASET_ID]).toEqual(
      expect.objectContaining({
        lookupRowCount: 2,
        lookupCsvText: LocationLookup.buildCsvText([rowA, rowB]),
      }),
    );
  });

  it("skips the join and keeps binding filtering on duplicate keys or out-of-range coordinates", async () => {
    const logSpy = spyConsoleForLeaks();
    const binding = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    const columns = makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID });
    const secretAddress = "42 Duplicate Secret Road";
    harness.getBindingMock.mockResolvedValue(binding);
    harness.getFoundMock.mockResolvedValueOnce([
      makeFoundLocationForTest({
        id: FOUND_LOCATION_ID,
        datasetId: BOUND_DATASET_ID,
        addressKey: "42 duplicate secret road",
        addressText: secretAddress,
      }),
      makeFoundLocationForTest({
        id: SECOND_FOUND_ID,
        datasetId: BOUND_DATASET_ID,
        addressKey: "42 duplicate secret road",
        addressText: secretAddress,
      }),
    ]);

    const duplicateResult = await loadDatasetLocations({
      tickets: { [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID) },
      columns,
    });

    expect(duplicateResult.stateByDatasetId[BOUND_DATASET_ID]).toBe(
      "unread-rows",
    );
    expect(duplicateResult.bindingByDatasetId[BOUND_DATASET_ID]).toEqual(
      binding,
    );
    expect(duplicateResult.stampByDatasetId[BOUND_DATASET_ID]).toBe(
      UNREAD_LOCATIONS_STAMP,
    );
    expect(
      duplicateResult.locationJoinByDatasetId[BOUND_DATASET_ID],
    ).toBeUndefined();

    harness.getFoundMock.mockResolvedValueOnce([
      makeFoundLocationForTest({
        datasetId: BOUND_DATASET_ID,
        latitude: 95,
        addressKey: "invalid coord key",
        addressText: "Invalid Coord Address",
      }),
    ]);

    const invalidCoordResult = await loadDatasetLocations({
      tickets: { [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID) },
      columns,
    });

    expect(invalidCoordResult.stateByDatasetId[BOUND_DATASET_ID]).toBe(
      "unread-rows",
    );
    expect(invalidCoordResult.bindingByDatasetId[BOUND_DATASET_ID]).toEqual(
      binding,
    );
    expect(
      invalidCoordResult.locationJoinByDatasetId[BOUND_DATASET_ID],
    ).toBeUndefined();
    logSpy.assertNoMarkers([
      secretAddress,
      "42 duplicate secret road",
      "invalid coord key",
      "Invalid Coord Address",
    ]);
  });

  it("does not join a stale fallback after found-row or settings invalidation", async () => {
    const binding = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    const columns = makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID });
    const initialRow = makeFoundLocationForTest({
      datasetId: BOUND_DATASET_ID,
      updatedAt: "2026-12-20T10:00:00.000Z",
    });
    const refreshedRow = makeFoundLocationForTest({
      datasetId: BOUND_DATASET_ID,
      latitude: 52.1,
      updatedAt: "2026-12-20T12:00:00.000Z",
    });
    harness.getBindingMock.mockResolvedValue(binding);
    harness.getFoundMock.mockResolvedValueOnce([initialRow]);

    const first = await loadDatasetLocations({
      tickets: { [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID) },
      columns,
    });
    expect(first.stateByDatasetId[BOUND_DATASET_ID]).toBe("ready");
    const initialStamp = first.stampByDatasetId[BOUND_DATASET_ID]!;

    await harness.queryClient.invalidateQueries({
      queryKey: GeocodedAddressClient.QueryKeys.getAllByDatasetId({
        datasetId: BOUND_DATASET_ID,
      }),
    });
    harness.getFoundMock.mockRejectedValueOnce(
      new TypeError("Failed to fetch"),
    );

    const afterRowInvalidation = await loadDatasetLocations({
      tickets: { [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID) },
      columns,
    });

    expect(afterRowInvalidation.stateByDatasetId[BOUND_DATASET_ID]).toBe(
      "unread-rows",
    );
    expect(afterRowInvalidation.stampByDatasetId[BOUND_DATASET_ID]).toBe(
      UNREAD_LOCATIONS_STAMP,
    );
    expect(
      afterRowInvalidation.locationJoinByDatasetId[BOUND_DATASET_ID],
    ).toBeUndefined();

    harness.getFoundMock.mockResolvedValueOnce([refreshedRow]);
    const recovered = await loadDatasetLocations({
      tickets: { [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID) },
      columns,
    });

    expect(recovered.stateByDatasetId[BOUND_DATASET_ID]).toBe("ready");
    expect(recovered.stampByDatasetId[BOUND_DATASET_ID]).not.toBe(initialStamp);
    expect(
      recovered.locationJoinByDatasetId[BOUND_DATASET_ID]?.lookupCsvText,
    ).toBe(LocationLookup.buildCsvText([refreshedRow]));

    await harness.queryClient.invalidateQueries({
      queryKey: DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
        datasetId: BOUND_DATASET_ID,
      }),
    });
    harness.getBindingMock.mockRejectedValueOnce(
      new TypeError("Failed to fetch"),
    );
    const foundCountBeforeSettingsFail = harness.getFoundMock.mock.calls.length;

    const afterSettingsInvalidation = await loadDatasetLocations({
      tickets: { [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID) },
      columns,
    });

    expect(afterSettingsInvalidation.stateByDatasetId[BOUND_DATASET_ID]).toBe(
      "unread-settings",
    );
    expect(
      afterSettingsInvalidation.bindingByDatasetId[BOUND_DATASET_ID],
    ).toBeUndefined();
    expect(
      afterSettingsInvalidation.locationJoinByDatasetId[BOUND_DATASET_ID],
    ).toBeUndefined();
    expect(
      afterSettingsInvalidation.stampByDatasetId[BOUND_DATASET_ID],
    ).toBeUndefined();
    expect(harness.getFoundMock.mock.calls.length).toBe(
      foundCountBeforeSettingsFail,
    );
  });

  it("recovers one failed bound dataset independently while a sibling stays degraded", async () => {
    const bindingOne = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    const secondFixture = makeSecondBoundDatasetFixture();
    const columns = [
      ...makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID }),
      ...secondFixture.columns,
    ];
    const rowOne = makeFoundLocationForTest({ datasetId: BOUND_DATASET_ID });
    let failFirstDataset = true;
    harness.getBindingMock.mockImplementation(async ({ datasetId }) => {
      return datasetId === BOUND_DATASET_ID
        ? bindingOne
        : secondFixture.binding;
    });
    harness.getFoundMock.mockImplementation(async ({ datasetId }) => {
      if (datasetId === BOUND_DATASET_ID && !failFirstDataset) {
        return [rowOne];
      }
      throw new Error("dataset rows temporarily unavailable");
    });

    const bothDegraded = await loadDatasetLocations({
      tickets: {
        [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
        [SECOND_BOUND_DATASET_ID]: harness.captureTicket(
          SECOND_BOUND_DATASET_ID,
        ),
      },
      columns,
    });
    expect(bothDegraded.stateByDatasetId).toEqual({
      [BOUND_DATASET_ID]: "unread-rows",
      [SECOND_BOUND_DATASET_ID]: "unread-rows",
    });

    failFirstDataset = false;
    const partialRecovery = await loadDatasetLocations({
      tickets: {
        [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
        [SECOND_BOUND_DATASET_ID]: harness.captureTicket(
          SECOND_BOUND_DATASET_ID,
        ),
      },
      columns,
    });

    expect(partialRecovery.stateByDatasetId).toEqual({
      [BOUND_DATASET_ID]: "ready",
      [SECOND_BOUND_DATASET_ID]: "unread-rows",
    });
    expect(partialRecovery.locationJoinByDatasetId[BOUND_DATASET_ID]).toEqual(
      expect.objectContaining({ lookupRowCount: 1 }),
    );
    expect(
      partialRecovery.locationJoinByDatasetId[SECOND_BOUND_DATASET_ID],
    ).toBeUndefined();
    expect(partialRecovery.stampByDatasetId[SECOND_BOUND_DATASET_ID]).toBe(
      UNREAD_LOCATIONS_STAMP,
    );
  });
});
