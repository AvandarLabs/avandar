/**
 * Publishing a saved query whose access, or whose copied file's access, ends
 * after its rows were read: nothing may be saved or uploaded.
 */

import "fake-indexeddb/auto";
import { i18n } from "@lingui/core";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import {
  _resetPublicationState,
  _withNativeDuckDb,
  MIDDLE_ID,
  OUTER_ID,
  SIBLING_ID,
} from "@/clients/__tests__/dashboardLocatedPublication.fixtures";
import { locatedPublicationMocks as mocks } from "@/clients/__tests__/dashboardLocatedPublication.mocks";
import { _publish } from "@/clients/__tests__/dashboardLocatedPublication.publish.fixtures";
import {
  _changeAfterLocatedRows,
  _changeDuringClaim,
  _refuseColumnsInTurn,
  _refuseOtherQuery,
  _refuseSourceColumns,
  COPIED_SIBLING_SETTINGS,
  REFUSED_UNPUBLISHED_REQUEST,
  SHARED_UNPUBLISHED_ID,
  UNPUBLISHED_ID,
} from "@/clients/__tests__/dashboardLocatedPublication.sourceChange.fixtures";
import {
  LOCATED_DATASET_ID,
  LOCATED_WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { WorkspaceQuerySession } from "@/clients/qetl/WorkspaceQuerySession/WorkspaceQuerySession";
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

/** Other work that reads the nested source while a publish waits. */
const OTHER_SOURCE_READS = [
  {
    reader: "another query",
    read: (): Promise<unknown> => {
      return WorkspaceQuerySession.runQuery({
        workspaceId: LOCATED_WORKSPACE_ID,
        rawSql: `SELECT * FROM "${LOCATED_DATASET_ID}"`,
      });
    },
  },
  {
    reader: "address collection",
    read: (): Promise<unknown> => {
      return WorkspaceQuerySession.collectAddressChains({
        workspaceId: LOCATED_WORKSPACE_ID,
        datasetId: LOCATED_DATASET_ID,
        addressColumnOriginalNames: ["address"],
        countryName: "",
        onlyMissing: false,
      });
    },
  },
] as const;

const REFUSED_LIST_CASES = OTHER_SOURCE_READS.flatMap((readCase) => {
  return (["workspaces", "datasets"] as const).flatMap((list) => {
    return ([401, 403] as const).map((status) => {
      return { ...readCase, list, status };
    });
  });
});

/** Saved queries a publish depends on, and whose saved rows it waits for. */
const PUBLISHED_SAVED_QUERIES = [
  {
    savedQuery: "a published saved query over the located source",
    publishedId: MIDDLE_ID,
    refusedId: MIDDLE_ID,
    savedDatasetId: LOCATED_DATASET_ID,
  },
  {
    savedQuery: "a published saved query over another saved query",
    publishedId: OUTER_ID,
    refusedId: OUTER_ID,
    savedDatasetId: MIDDLE_ID,
  },
  {
    savedQuery: "a saved query that the published one reads",
    publishedId: OUTER_ID,
    refusedId: MIDDLE_ID,
    savedDatasetId: MIDDLE_ID,
  },
] as const;

const REFUSED_SAVED_QUERY_CASES = PUBLISHED_SAVED_QUERIES.flatMap(
  (savedQueryCase) => {
    return (
      [
        { request: "the workspace list", mock: "workspaces" },
        { request: "the dataset list", mock: "datasets" },
        { request: "its SQL", mock: "virtualDatasets" },
      ] as const
    ).map((requestCase) => {
      return { ...savedQueryCase, ...requestCase };
    });
  },
);

it.each([
  [
    "401 after every located row was read",
    () => {
      return _refuseSourceColumns(401);
    },
  ],
  [
    "403 after every located row was read",
    () => {
      return _refuseSourceColumns(403);
    },
  ],
  [
    "403 for two other datasets and then for the nested source",
    () => {
      return _refuseColumnsInTurn([
        { datasetIds: [UNPUBLISHED_ID], status: 403 },
        { datasetIds: [SHARED_UNPUBLISHED_ID], status: 403 },
        { datasetIds: [LOCATED_DATASET_ID], status: 403 },
      ]);
    },
  ],
  [
    "403 for two other datasets and then for one of them with the nested source",
    () => {
      return _refuseColumnsInTurn([
        REFUSED_UNPUBLISHED_REQUEST,
        {
          datasetIds: [LOCATED_DATASET_ID, SHARED_UNPUBLISHED_ID],
          status: 403,
        },
      ]);
    },
  ],
  [
    "403 for two other datasets and then 401 for one of them with the nested source",
    () => {
      return _refuseColumnsInTurn([
        REFUSED_UNPUBLISHED_REQUEST,
        {
          datasetIds: [LOCATED_DATASET_ID, SHARED_UNPUBLISHED_ID],
          status: 401,
        },
      ]);
    },
  ],
] as const)(
  "uploads nothing when the server answers %s",
  async (_label, refuse) => {
    await _withNativeDuckDb(async () => {
      const change = vi.fn(refuse);
      _changeAfterLocatedRows(change);

      await expect(
        _publish({ settings: COPIED_SIBLING_SETTINGS }),
      ).rejects.toMatchObject({ name: "LocationReadScopeError" });

      expect(change).toHaveBeenCalledTimes(1);
      expect(mocks.uploadDataset).not.toHaveBeenCalled();
      expect(mocks.uploadMap).not.toHaveBeenCalled();
      expect(mocks.commit).not.toHaveBeenCalled();
    });
  },
);

it.each(REFUSED_LIST_CASES)(
  "uploads nothing when $reader is answered $status for the list of $list after every located row was read",
  async ({ read, list, status }) => {
    await _withNativeDuckDb(async () => {
      const change = vi.fn(async () => {
        mocks[list].mockRejectedValueOnce(
          Object.assign(new Error("refused"), { status }),
        );
        await expect(read()).rejects.toMatchObject({ status });
      });
      _changeAfterLocatedRows(change);

      await expect(
        _publish({ settings: COPIED_SIBLING_SETTINGS }),
      ).rejects.toMatchObject({ name: "LocationReadScopeError" });

      expect(change).toHaveBeenCalledTimes(1);
      expect(mocks.uploadDataset).not.toHaveBeenCalled();
      expect(mocks.uploadMap).not.toHaveBeenCalled();
      expect(mocks.commit).not.toHaveBeenCalled();
    });
  },
);

it.each(REFUSED_SAVED_QUERY_CASES)(
  "uploads nothing when another query of $savedQuery is answered 403 for $request",
  async ({ mock, publishedId, refusedId, savedDatasetId }) => {
    await _withNativeDuckDb(async () => {
      const sourceEpoch = LocationReadScope.getDatasetEpoch(LOCATED_DATASET_ID);
      const change = vi.fn(() => {
        return _refuseOtherQuery({ datasetId: refusedId, mock });
      });
      _changeAfterLocatedRows(change, savedDatasetId);

      await expect(
        _publish({
          settings: COPIED_SIBLING_SETTINGS,
          datasetIds: [publishedId, SIBLING_ID],
        }),
      ).rejects.toMatchObject({ name: "LocationReadScopeError" });

      expect(change).toHaveBeenCalledTimes(1);
      expect(LocationReadScope.getDatasetEpoch(LOCATED_DATASET_ID)).toBe(
        sourceEpoch,
      );
      expect(mocks.uploadDataset).not.toHaveBeenCalled();
      expect(mocks.uploadMap).not.toHaveBeenCalled();
      expect(mocks.commit).not.toHaveBeenCalled();
    });
  },
);

it.each([
  ["while the located rows are read", _changeAfterLocatedRows],
  ["before any row is read", _changeDuringClaim],
] as const)(
  "uploads nothing when access to a copied file ends %s",
  async (_label, changeDuringPublish) => {
    await _withNativeDuckDb(async () => {
      const change = vi.fn(() => {
        return _refuseOtherQuery({ datasetId: SIBLING_ID, mock: "datasets" });
      });
      changeDuringPublish(change);

      await expect(
        _publish({ settings: COPIED_SIBLING_SETTINGS }),
      ).rejects.toMatchObject({ name: "LocationReadScopeError" });

      expect(change).toHaveBeenCalledTimes(1);
      expect(mocks.uploadDataset).not.toHaveBeenCalled();
      expect(mocks.commit).not.toHaveBeenCalled();
    });
  },
);

it.each([
  { copy: "stored copy", mock: "downloadDataset", datasetId: SIBLING_ID },
  { copy: "query definition", mock: "virtualDataset", datasetId: OUTER_ID },
] as const)(
  "ends access to a dataset whose $copy the server refuses to a publish",
  async ({ mock, datasetId }) => {
    await _withNativeDuckDb(async () => {
      const epoch = LocationReadScope.getDatasetEpoch(datasetId);
      mocks[mock].mockRejectedValue(
        Object.assign(new Error("refused"), { status: 403 }),
      );

      await expect(
        _publish({ settings: COPIED_SIBLING_SETTINGS }),
      ).rejects.toThrow();

      expect(LocationReadScope.getDatasetEpoch(datasetId)).toBe(epoch + 1);
      expect(mocks.commit).not.toHaveBeenCalled();
    });
  },
);
