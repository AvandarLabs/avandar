/**
 * Publishing a saved query whose nested location source changes, or whose
 * access ends, before its rows are all read: only rows read after the change
 * may be saved or uploaded, and nothing once access is lost.
 */

import "fake-indexeddb/auto";
import { i18n } from "@lingui/core";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import {
  _readUploadedRows,
  _resetPublicationState,
  _withNativeDuckDb,
  DEFAULT_SETTINGS,
  MIDDLE_ID,
  OUTER_ID,
} from "@/clients/__tests__/dashboardLocatedPublication.fixtures";
import { locatedPublicationMocks as mocks } from "@/clients/__tests__/dashboardLocatedPublication.mocks";
import {
  _breakLocationSource,
  _publish,
} from "@/clients/__tests__/dashboardLocatedPublication.publish.fixtures";
import {
  _changeAfterOuterSql,
  _editFoundLocation,
  _readMiddlePayload,
  _refuseSourceColumns,
  _spyOnWrites,
} from "@/clients/__tests__/dashboardLocatedPublication.sourceChange.fixtures";
import { getScopeDependencies } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/locationScopeState";
import { LocationSnapshotObsoleteError } from "@/clients/qetl/QueryMediator/locationSnapshotObsolete";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { AvaDexie } from "@/db/dexie/AvaDexie";

beforeAll(() => {
  i18n.load("en", {});
  i18n.activate("en");
});

beforeEach(_resetPublicationState);

afterAll(async () => {
  AvaQueryClient.clear();
  await AvaDexie.DB.delete();
});

it("uploads only rows read after a nested source changes", async () => {
  await _withNativeDuckDb(async () => {
    const writes = _spyOnWrites();
    let writesWhenChanged: number | undefined;
    _changeAfterOuterSql(async () => {
      writesWhenChanged = writes.count();
      await _editFoundLocation();
    });

    await _publish({ settings: DEFAULT_SETTINGS });

    expect(writesWhenChanged).toBe(0);
    const rows = await _readUploadedRows({ datasetId: OUTER_ID });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      latitude: 41,
      longitude: -74,
      location_match: "placed by hand",
    });
  });
});

it("uploads nothing when a chart read the nested source before it changed", async () => {
  await _withNativeDuckDb(async () => {
    _changeAfterOuterSql(_editFoundLocation);

    await expect(
      _publish({
        settings: DEFAULT_SETTINGS,
        datasetIds: [MIDDLE_ID, OUTER_ID],
      }),
    ).rejects.toBeInstanceOf(LocationSnapshotObsoleteError);

    expect(mocks.uploadDataset).not.toHaveBeenCalled();
    expect(mocks.uploadMap).not.toHaveBeenCalled();
  });
});

it("uploads nothing and keeps saved rows when the changed source fails", async () => {
  await _withNativeDuckDb(async () => {
    await _publish({ settings: DEFAULT_SETTINGS });
    const priorPayload = await _readMiddlePayload();
    expect(priorPayload).toBeDefined();
    mocks.uploadDataset.mockClear();
    mocks.uploadMap.mockClear();
    const writes = _spyOnWrites();
    _changeAfterOuterSql(async () => {
      _breakLocationSource("found rows read");
      getScopeDependencies().queryClient.clear();
    });

    await expect(
      _publish({ settings: DEFAULT_SETTINGS, isRepublish: true }),
    ).rejects.toThrow("location results could not be read");

    expect(writes.count()).toBe(0);
    expect(await _readMiddlePayload()).toEqual(priorPayload);
    expect(mocks.uploadDataset).not.toHaveBeenCalled();
    expect(mocks.uploadMap).not.toHaveBeenCalled();
  });
});

it.each([401, 403] as const)(
  "uploads nothing and keeps saved rows when the server answers %s before the published query finishes",
  async (status) => {
    await _withNativeDuckDb(async () => {
      await _publish({ settings: DEFAULT_SETTINGS });
      const priorPayload = await _readMiddlePayload();
      expect(priorPayload).toBeDefined();
      mocks.uploadDataset.mockClear();
      const writes = _spyOnWrites();
      _changeAfterOuterSql(() => {
        return _refuseSourceColumns(status);
      });
      getScopeDependencies().queryClient.clear();

      await expect(
        _publish({ settings: DEFAULT_SETTINGS, isRepublish: true }),
      ).rejects.toMatchObject({ name: "LocationReadScopeError" });

      expect(writes.count()).toBe(0);
      expect(await _readMiddlePayload()).toEqual(priorPayload);
      expect(mocks.uploadDataset).not.toHaveBeenCalled();
      expect(mocks.uploadMap).not.toHaveBeenCalled();
    });
  },
);
