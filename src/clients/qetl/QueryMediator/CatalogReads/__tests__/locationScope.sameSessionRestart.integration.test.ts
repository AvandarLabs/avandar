/**
 * Integration tests mounting real `CatalogReads` location queries and firing
 * unchanged-session auth events, covering which mounted queries reload and
 * which stay untouched.
 */

import { QueryObserver } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LOCATED_DATASET_ID,
  LOCATED_USER_ID,
  makeFoundLocationForTest,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import {
  createCatalogReadsTestHarness,
  createDeferred,
  teardownCatalogReadsTestHarness,
} from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";
import { CatalogReads } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { CatalogReadsTestHarness } from "@/clients/qetl/QueryMediator/CatalogReads/__tests__/catalogReadsTestHarness";

const SESSION_ID = "sess-1";
const UNCHANGED_SESSION_EVENTS = ["SIGNED_IN", "TOKEN_REFRESHED"] as const;

type UnchangedSessionEvent = (typeof UNCHANGED_SESSION_EVENTS)[number];

let harness: CatalogReadsTestHarness;
let unmountCallbacks: Array<() => void>;

function _fireUnchangedSessionEvent(event: UnchangedSessionEvent): void {
  LocationReadScope.onAuthChange(event, LOCATED_USER_ID, {
    sessionId: SESSION_ID,
  });
}

function _mountSettingsQuery() {
  const observer = new QueryObserver(
    harness.queryClient,
    CatalogReads.getGeocodingBindingQuery(LOCATED_DATASET_ID),
  );
  unmountCallbacks.push(observer.subscribe(() => {}));
  return observer;
}

function _mountFoundLocationsQuery() {
  const observer = new QueryObserver(
    harness.queryClient,
    CatalogReads.getFoundLocationsQuery(LOCATED_DATASET_ID),
  );
  unmountCallbacks.push(observer.subscribe(() => {}));
  return observer;
}

async function _mountFailedSettingsQuery() {
  harness.getBindingMock.mockRejectedValueOnce(new Error("network down"));
  const observer = _mountSettingsQuery();
  await vi.waitFor(() => {
    expect(observer.getCurrentResult().isError).toBe(true);
  });
  return observer;
}

beforeEach(() => {
  harness = createCatalogReadsTestHarness();
  unmountCallbacks = [];
  QueryableRelationColumns.clear();
  LocationReadScope.onAuthChange("SIGNED_IN", LOCATED_USER_ID, {
    sessionId: SESSION_ID,
  });
});

afterEach(async () => {
  unmountCallbacks.forEach((unmount) => {
    unmount();
  });
  QueryableRelationColumns.clear();
  await teardownCatalogReadsTestHarness(harness.queryClient);
});

describe("mounted location queries across unchanged-session auth events", () => {
  it.each(UNCHANGED_SESSION_EVENTS)(
    "reloads a failed mounted settings query on %s in the same generation",
    async (event) => {
      const observer = await _mountFailedSettingsQuery();
      const generationBefore = LocationReadScope.getSessionGeneration();

      _fireUnchangedSessionEvent(event);

      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toEqual(
          makeLocationSettingsForTest(),
        );
      });
      expect(LocationReadScope.getSessionGeneration()).toBe(generationBefore);
    },
  );

  it.each(UNCHANGED_SESSION_EVENTS)(
    "reloads mounted settings and found locations on %s after revoke()",
    async (event) => {
      const settingsObserver = _mountSettingsQuery();
      const foundObserver = _mountFoundLocationsQuery();
      await vi.waitFor(() => {
        expect(settingsObserver.getCurrentResult().data).toBeDefined();
        expect(foundObserver.getCurrentResult().data).toBeDefined();
      });

      LocationReadScope.revoke();
      expect(settingsObserver.getCurrentResult().data).toBeUndefined();
      expect(foundObserver.getCurrentResult().data).toBeUndefined();
      const generationAfterRevoke = LocationReadScope.getSessionGeneration();

      _fireUnchangedSessionEvent(event);

      await vi.waitFor(() => {
        expect(settingsObserver.getCurrentResult().data).toEqual(
          makeLocationSettingsForTest(),
        );
        expect(foundObserver.getCurrentResult().data).toEqual([
          makeFoundLocationForTest(),
        ]);
      });
      expect(LocationReadScope.getSessionGeneration()).toBe(
        generationAfterRevoke,
      );
    },
  );

  it.each(UNCHANGED_SESSION_EVENTS)(
    "reloads a mounted settings query on %s after one dataset is revoked",
    async (event) => {
      const observer = _mountSettingsQuery();
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toBeDefined();
      });
      LocationReadScope.revoke(LOCATED_DATASET_ID);
      expect(observer.getCurrentResult().data).toBeUndefined();

      _fireUnchangedSessionEvent(event);

      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toEqual(
          makeLocationSettingsForTest(),
        );
      });
    },
  );

  it.each(UNCHANGED_SESSION_EVENTS)(
    "keeps a loaded view reusable on %s while its settings query is failed",
    async (event) => {
      await _mountFailedSettingsQuery();
      QueryableRelationColumns.remember({
        datasetId: LOCATED_DATASET_ID,
        columns: "all",
        staleAt: undefined,
        projectionKey: "loaded-without-settings",
      });
      const reload = createDeferred<DatasetGeocodingBinding.T>();
      harness.getBindingMock.mockReturnValueOnce(reload.promise);

      _fireUnchangedSessionEvent(event);

      expect(
        QueryableRelationColumns.isReloadRequired(LOCATED_DATASET_ID),
      ).toBe(false);
      reload.resolve(makeLocationSettingsForTest());
    },
  );

  it.each(UNCHANGED_SESSION_EVENTS)(
    "never refetches a loaded mounted settings query on %s",
    async (event) => {
      const observer = _mountSettingsQuery();
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toBeDefined();
      });

      _fireUnchangedSessionEvent(event);

      expect(observer.getCurrentResult().fetchStatus).toBe("idle");
      expect(observer.getCurrentResult().data).toEqual(
        makeLocationSettingsForTest(),
      );
      expect(harness.getBindingMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each(UNCHANGED_SESSION_EVENTS)(
    "lets an in-flight mounted settings query finish its first read on %s",
    async (event) => {
      const firstRead = createDeferred<DatasetGeocodingBinding.T>();
      harness.getBindingMock.mockReturnValueOnce(firstRead.promise);
      const observer = _mountSettingsQuery();
      await vi.waitFor(() => {
        expect(harness.getBindingMock).toHaveBeenCalledTimes(1);
      });

      _fireUnchangedSessionEvent(event);
      firstRead.resolve(makeLocationSettingsForTest());

      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toEqual(
          makeLocationSettingsForTest(),
        );
      });
      expect(harness.getBindingMock).toHaveBeenCalledTimes(1);
    },
  );
});
