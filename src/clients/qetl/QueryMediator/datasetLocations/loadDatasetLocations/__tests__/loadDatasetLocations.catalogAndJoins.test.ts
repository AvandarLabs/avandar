/**
 * Unit and integration tests for `loadDatasetLocations` covering mixed
 * bound/unbound/failed catalogs, ID-only column resolution, valid empty reads,
 * broken bindings, immutability, and zero sensitive log payloads.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LocationJoinSql } from "@/clients/DuckDbClient/LocationJoinSql/LocationJoinSql";
import {
  LOCATED_CITY_COLUMN_ID,
  LOCATED_LATITUDE_COLUMN_ID,
  LOCATED_STREET_COLUMN_ID,
  makeFoundLocationForTest,
  makeLocatedColumnForTest,
  makeLocatedColumnsForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  BOUND_DATASET_ID,
  COLLIDING_LAT_COLUMN_ID,
  createLocationCatalogTestHarness,
  FAILED_DATASET_ID,
  makeUnboundAndFailedColumns,
  spyConsoleForLeaks,
  UNBOUND_DATASET_ID,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/__tests__/loadDatasetLocations.fixtures";
import {
  loadDatasetLocations,
  NO_DATASET_LOCATIONS,
} from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import {
  LocationLookup,
  UNREAD_LOCATIONS_STAMP,
} from "@/clients/qetl/QueryMediator/datasetLocations/LocationLookup/LocationLookup";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { LocationCatalogTestHarness } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/__tests__/loadDatasetLocations.fixtures";

let harness: LocationCatalogTestHarness;

beforeEach(() => {
  harness = createLocationCatalogTestHarness();
});

afterEach(async () => {
  await harness.cleanup();
});

describe("loadDatasetLocations mixed catalog reads", () => {
  it("returns NO_DATASET_LOCATIONS without catalog reads when tickets are empty", async () => {
    const catalog = await loadDatasetLocations({
      tickets: {},
      columns: undefined,
    });

    expect(catalog).toBe(NO_DATASET_LOCATIONS);
    expect(catalog).toEqual({
      bindingByDatasetId: {},
      locationColumnsByDatasetId: {},
      locationJoinByDatasetId: {},
      snapshotProofsByDatasetId: {},
      stampByDatasetId: {},
      stateByDatasetId: {},
    });
    expect(harness.bindingCalls).toEqual([]);
    expect(harness.foundCalls).toEqual([]);
    expect(harness.getDatasetColumnsMock).not.toHaveBeenCalled();
  });

  it("reads found rows only for the valid bound dataset and degrades failed settings locally", async () => {
    const binding = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    const foundRow = makeFoundLocationForTest({ datasetId: BOUND_DATASET_ID });
    const columns = [
      ...makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID }),
      ...makeUnboundAndFailedColumns(),
    ];
    harness.getBindingMock.mockImplementation(async ({ datasetId }) => {
      harness.bindingCalls.push(datasetId);
      if (datasetId === BOUND_DATASET_ID) {
        return binding;
      }
      if (datasetId === UNBOUND_DATASET_ID) {
        return undefined;
      }
      throw new Error("settings network outage");
    });
    harness.getFoundMock.mockImplementation(async ({ datasetId }) => {
      harness.foundCalls.push(datasetId);
      return [foundRow];
    });

    const catalog = await loadDatasetLocations({
      tickets: {
        [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
        [UNBOUND_DATASET_ID]: harness.captureTicket(UNBOUND_DATASET_ID),
        [FAILED_DATASET_ID]: harness.captureTicket(FAILED_DATASET_ID),
      },
      columns,
    });

    expect(harness.foundCalls).toEqual([BOUND_DATASET_ID]);
    expect(harness.getDatasetColumnsMock).not.toHaveBeenCalled();
    expect(catalog.stateByDatasetId).toEqual({
      [BOUND_DATASET_ID]: "ready",
      [UNBOUND_DATASET_ID]: "unbound",
      [FAILED_DATASET_ID]: "unread-settings",
    });
    expect(catalog.bindingByDatasetId).toEqual({
      [BOUND_DATASET_ID]: binding,
    });
    expect(catalog.locationColumnsByDatasetId[BOUND_DATASET_ID]).toEqual({
      addressColumnOriginalNames: ["street", "city"],
      outputColumnNames: {
        latitude: "latitude",
        longitude: "longitude",
        locationMatch: "location_match",
      },
    });
    expect(catalog.locationJoinByDatasetId[BOUND_DATASET_ID]).toEqual({
      addressKeySql: LocationJoinSql.buildRowAddressKeySql(["street", "city"]),
      lookupCsvText: LocationLookup.buildCsvText([foundRow]),
      lookupRowCount: 1,
      outputColumnNames: {
        latitude: "latitude",
        longitude: "longitude",
        locationMatch: "location_match",
      },
    });
    expect(catalog.stampByDatasetId[BOUND_DATASET_ID]).toBe(
      await LocationLookup.digestStamp(
        LocationLookup.buildStamp({
          binding,
          locationColumns:
            catalog.locationColumnsByDatasetId[BOUND_DATASET_ID]!,
          addresses: [foundRow],
        }),
      ),
    );
    expect(catalog.locationJoinByDatasetId[UNBOUND_DATASET_ID]).toBeUndefined();
    expect(catalog.stampByDatasetId[UNBOUND_DATASET_ID]).toBeUndefined();
    expect(catalog.bindingByDatasetId[FAILED_DATASET_ID]).toBeUndefined();
    expect(catalog.locationJoinByDatasetId[FAILED_DATASET_ID]).toBeUndefined();
    expect(catalog.stampByDatasetId[FAILED_DATASET_ID]).toBeUndefined();
  });

  it("marks a valid empty found-locations read as ready with count zero", async () => {
    const binding = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    const columns = makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID });
    harness.getBindingMock.mockResolvedValue(binding);
    harness.getFoundMock.mockImplementation(async ({ datasetId }) => {
      harness.foundCalls.push(datasetId);
      return [];
    });

    const catalog = await loadDatasetLocations({
      tickets: { [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID) },
      columns,
    });

    expect(catalog.stateByDatasetId[BOUND_DATASET_ID]).toBe("ready");
    expect(catalog.locationJoinByDatasetId[BOUND_DATASET_ID]).toEqual({
      addressKeySql: LocationJoinSql.buildRowAddressKeySql(["street", "city"]),
      lookupCsvText: LocationLookup.buildCsvText([]),
      lookupRowCount: 0,
      outputColumnNames: {
        latitude: "latitude",
        longitude: "longitude",
        locationMatch: "location_match",
      },
    });
    expect(catalog.stampByDatasetId[BOUND_DATASET_ID]).not.toBe(
      UNREAD_LOCATIONS_STAMP,
    );
    expect(catalog.stampByDatasetId[BOUND_DATASET_ID]).toBe(
      await LocationLookup.digestStamp(
        LocationLookup.buildStamp({
          binding,
          locationColumns:
            catalog.locationColumnsByDatasetId[BOUND_DATASET_ID]!,
          addresses: [],
        }),
      ),
    );
  });

  it("resolves renamed outputs by column ID and address keys by originalName", async () => {
    const binding = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
      addressColumnIds: [LOCATED_CITY_COLUMN_ID, LOCATED_STREET_COLUMN_ID],
    });
    const columns = makeLocatedColumnsForTest({
      datasetId: BOUND_DATASET_ID,
      street: { originalName: "raw_street", name: "Street Display" },
      city: { originalName: "raw_city", name: "City Display" },
      latitude: { originalName: "location_latitude", name: "Custom Lat" },
      longitude: { originalName: "location_longitude", name: "Custom Lng" },
      match: { originalName: "location_match", name: "Match Quality" },
    });
    const foundRow = makeFoundLocationForTest({ datasetId: BOUND_DATASET_ID });
    harness.getBindingMock.mockResolvedValue(binding);
    harness.getFoundMock.mockResolvedValue([foundRow]);

    const catalog = await loadDatasetLocations({
      tickets: { [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID) },
      columns,
    });

    expect(catalog.stateByDatasetId[BOUND_DATASET_ID]).toBe("ready");
    expect(catalog.locationJoinByDatasetId[BOUND_DATASET_ID]).toEqual({
      addressKeySql: LocationJoinSql.buildRowAddressKeySql([
        "raw_city",
        "raw_street",
      ]),
      lookupCsvText: LocationLookup.buildCsvText([foundRow]),
      lookupRowCount: 1,
      outputColumnNames: {
        latitude: "Custom Lat",
        longitude: "Custom Lng",
        locationMatch: "Match Quality",
      },
    });
  });
});

describe("loadDatasetLocations broken bindings, immutability, and logs", () => {
  it("retains binding IDs and skips joins when an address input column is missing", async () => {
    const binding = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    const columnsWithoutCity = makeLocatedColumnsForTest({
      datasetId: BOUND_DATASET_ID,
    }).filter((column) => {
      return column.id !== LOCATED_CITY_COLUMN_ID;
    });
    harness.getBindingMock.mockResolvedValue(binding);

    const catalog = await loadDatasetLocations({
      tickets: { [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID) },
      columns: columnsWithoutCity,
    });

    expect(catalog.stateByDatasetId[BOUND_DATASET_ID]).toBe("broken");
    expect(catalog.bindingByDatasetId[BOUND_DATASET_ID]).toEqual(binding);
    expect(
      catalog.locationColumnsByDatasetId[BOUND_DATASET_ID],
    ).toBeUndefined();
    expect(catalog.locationJoinByDatasetId[BOUND_DATASET_ID]).toBeUndefined();
    expect(catalog.stampByDatasetId[BOUND_DATASET_ID]).toBeUndefined();
    expect(harness.foundCalls).toEqual([]);
  });

  it("retains binding IDs and skips joins on output column ID drift even with matching names", async () => {
    const binding = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    const driftedColumns = makeLocatedColumnsForTest({
      datasetId: BOUND_DATASET_ID,
    }).map((column) => {
      return column.id === LOCATED_LATITUDE_COLUMN_ID
        ? makeLocatedColumnForTest({
            id: COLLIDING_LAT_COLUMN_ID,
            datasetId: BOUND_DATASET_ID,
            originalName: "latitude",
            name: "latitude",
          })
        : column;
    });
    harness.getBindingMock.mockResolvedValue(binding);

    const catalog = await loadDatasetLocations({
      tickets: { [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID) },
      columns: driftedColumns,
    });

    expect(catalog.stateByDatasetId[BOUND_DATASET_ID]).toBe("broken");
    expect(catalog.bindingByDatasetId[BOUND_DATASET_ID]).toEqual(binding);
    expect(catalog.locationJoinByDatasetId[BOUND_DATASET_ID]).toBeUndefined();
    expect(catalog.stampByDatasetId[BOUND_DATASET_ID]).toBeUndefined();
    expect(harness.foundCalls).toEqual([]);
  });

  it("marks bound datasets broken with known binding when columns are undefined while unbound stays unbound", async () => {
    const binding = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    harness.getBindingMock.mockImplementation(async ({ datasetId }) => {
      harness.bindingCalls.push(datasetId);
      return datasetId === BOUND_DATASET_ID ? binding : undefined;
    });

    const catalog = await loadDatasetLocations({
      tickets: {
        [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
        [UNBOUND_DATASET_ID]: harness.captureTicket(UNBOUND_DATASET_ID),
      },
      columns: undefined,
    });

    expect(catalog.stateByDatasetId).toEqual({
      [BOUND_DATASET_ID]: "broken",
      [UNBOUND_DATASET_ID]: "unbound",
    });
    expect(catalog.bindingByDatasetId).toEqual({ [BOUND_DATASET_ID]: binding });
    expect(catalog.locationJoinByDatasetId).toEqual({});
    expect(catalog.stampByDatasetId).toEqual({});
    expect(harness.foundCalls).toEqual([]);
    expect(harness.getDatasetColumnsMock).not.toHaveBeenCalled();
  });

  it("does not mutate inputs or emit sensitive payloads in logs or stamps", async () => {
    const logSpy = spyConsoleForLeaks();
    const secretKey = "999 secret lane, hiddenburg";
    const secretText = "999 Secret Lane, Hiddenburg";
    const secretLabel = "999 Secret Matched Label";
    const secretErrorToken = "SECRET_TOKEN_XYZ_987";
    const binding = makeLocationSettingsForTest({
      datasetId: BOUND_DATASET_ID,
    });
    const foundRow = makeFoundLocationForTest({
      datasetId: BOUND_DATASET_ID,
      addressKey: secretKey,
      addressText: secretText,
      matchedLabel: secretLabel,
      latitude: 14.567891,
      longitude: -91.234567,
    });
    const columns: readonly DatasetColumn.T[] = Object.freeze(
      makeLocatedColumnsForTest({ datasetId: BOUND_DATASET_ID }).map((col) => {
        return Object.freeze({ ...col });
      }),
    );
    const tickets = Object.freeze({
      [BOUND_DATASET_ID]: harness.captureTicket(BOUND_DATASET_ID),
      [FAILED_DATASET_ID]: harness.captureTicket(FAILED_DATASET_ID),
    });
    harness.getBindingMock.mockImplementation(async ({ datasetId }) => {
      if (datasetId === BOUND_DATASET_ID) {
        return binding;
      }
      throw new Error(`raw failure ${secretErrorToken} ${secretText}`);
    });
    harness.getFoundMock.mockResolvedValue([foundRow]);

    const catalog = await loadDatasetLocations({ tickets, columns });

    expect(Object.isFrozen(catalog)).toBe(true);
    expect(Object.isFrozen(catalog.bindingByDatasetId)).toBe(true);
    expect(Object.isFrozen(catalog.locationColumnsByDatasetId)).toBe(true);
    expect(
      Object.isFrozen(catalog.locationColumnsByDatasetId[BOUND_DATASET_ID]),
    ).toBe(true);
    expect(Object.isFrozen(catalog.locationJoinByDatasetId)).toBe(true);
    expect(
      Object.isFrozen(catalog.locationJoinByDatasetId[BOUND_DATASET_ID]),
    ).toBe(true);
    expect(Object.isFrozen(catalog.stampByDatasetId)).toBe(true);
    expect(Object.isFrozen(catalog.stateByDatasetId)).toBe(true);
    expect(Object.isFrozen(NO_DATASET_LOCATIONS)).toBe(true);
    expect(logSpy.getRecordedText()).toContain(
      "Skipping dataset location join",
    );
    expect(logSpy.getRecordedText()).toContain(FAILED_DATASET_ID);
    const sensitiveMarkers = [
      secretKey,
      secretText,
      secretLabel,
      "14.567891",
      "-91.234567",
      secretErrorToken,
    ];
    logSpy.assertNoMarkers(sensitiveMarkers);
    const stamp = catalog.stampByDatasetId[BOUND_DATASET_ID]!;
    sensitiveMarkers.forEach((marker) => {
      expect(stamp).not.toContain(marker);
    });
  });
});
