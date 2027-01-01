/** Tests how saved query rows are checked against their location sources. */

import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  LOCATED_DATASET_ID,
  makeLocationSettingsForTest,
} from "@/clients/qetl/QueryMediator/__tests__/datasetLocations.fixtures";
import { NO_DATASET_LOCATIONS } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";
import { LocationSnapshotObsoleteError } from "@/clients/qetl/QueryMediator/locationSnapshotObsolete";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import {
  collectLoadedLocationSources,
  getCatalogLocationSource,
  mergeLocationSources,
  validateVirtualLocationSources,
} from "@/clients/qetl/QueryMediator/relationLoading/virtualLocationSources";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualLocationSource } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { DatasetLocationsCatalog } from "@/clients/qetl/QueryMediator/datasetLocations/loadDatasetLocations/loadDatasetLocations";

const DATASET_ID = LOCATED_DATASET_ID;
const SECOND_ID = "22222222-2222-4222-8222-222222222278" as Dataset.Id;
const QUERY_ID = "22222222-2222-4222-8222-222222222279" as Dataset.Id;
const UNBOUND = { datasetId: DATASET_ID, state: "unbound" } as const;
const SECOND_UNBOUND = { datasetId: SECOND_ID, state: "unbound" } as const;
const READY = {
  datasetId: DATASET_ID,
  state: "ready",
  bindingRevision: "settings-1",
  stamp: "matches-1",
  joinState: "joined",
} as const;
const UNJOINED = { ...READY, joinState: "unjoined" } as const;

const READY_CATALOG: DatasetLocationsCatalog = {
  ...NO_DATASET_LOCATIONS,
  bindingByDatasetId: { [DATASET_ID]: makeLocationSettingsForTest() },
  stampByDatasetId: { [DATASET_ID]: "matches-1" },
  stateByDatasetId: { [DATASET_ID]: "ready" },
};

function _readNow(current: readonly VirtualLocationSource[]) {
  return vi.fn(async () => {
    return new Map(
      current.map((source) => {
        return [source.datasetId, source] as const;
      }),
    );
  });
}

beforeEach(() => {
  QueryableRelationColumns.clear();
});

describe("validateVirtualLocationSources", () => {
  it.each([
    { name: "no locations then or now", saved: UNBOUND, current: UNBOUND },
    { name: "the same matches", saved: READY, current: READY },
    { name: "rows that used no match", saved: UNJOINED, current: READY },
  ])("serves rows with $name", async ({ saved, current }) => {
    await expect(
      validateVirtualLocationSources({
        sources: [saved],
        readCurrent: _readNow([current]),
      }),
    ).resolves.toBe("current");
  });

  it.each([
    { name: "locations were added", saved: UNBOUND, current: READY },
    { name: "locations were removed", saved: READY, current: UNBOUND },
    {
      name: "a match was edited",
      saved: READY,
      current: { ...READY, stamp: "matches-2" },
    },
    {
      name: "the settings changed",
      saved: READY,
      current: { ...READY, bindingRevision: "settings-2" },
    },
    { name: "matches no longer join", saved: READY, current: UNJOINED },
  ])("misses after $name", async ({ saved, current }) => {
    await expect(
      validateVirtualLocationSources({
        sources: [SECOND_UNBOUND, saved],
        readCurrent: _readNow([SECOND_UNBOUND, current]),
      }),
    ).resolves.toBe("miss");
  });

  it("misses when a source cannot be verified now", async () => {
    await expect(
      validateVirtualLocationSources({
        sources: [UNBOUND, SECOND_UNBOUND],
        readCurrent: _readNow([UNBOUND]),
      }),
    ).resolves.toBe("miss");
  });

  it.each(["unverified", undefined] as const)(
    "misses without reading when rows name their sources as %s",
    async (sources) => {
      const readCurrent = _readNow([]);
      await expect(
        validateVirtualLocationSources({ sources, readCurrent }),
      ).resolves.toBe("miss");
      expect(readCurrent).not.toHaveBeenCalled();
    },
  );

  it("serves rows read from no dataset without reading", async () => {
    const readCurrent = _readNow([]);
    await expect(
      validateVirtualLocationSources({ sources: [], readCurrent }),
    ).resolves.toBe("current");
    expect(readCurrent).not.toHaveBeenCalled();
  });

  it("rejects when a source may no longer be read", async () => {
    await expect(
      validateVirtualLocationSources({
        sources: [UNBOUND],
        readCurrent: async () => {
          throw new Error("Access was removed");
        },
      }),
    ).rejects.toThrow("Access was removed");
  });
});

describe("mergeLocationSources", () => {
  it("keeps one source per dataset, preferring the read that joined", () => {
    expect(
      mergeLocationSources([UNJOINED, SECOND_UNBOUND, READY, UNJOINED]),
    ).toEqual([READY, SECOND_UNBOUND]);
  });

  it.each([UNBOUND, { ...READY, stamp: "matches-2" }])(
    "refuses two different reads of one dataset",
    (second) => {
      expect(() => {
        mergeLocationSources([READY, second]);
      }).toThrow(LocationSnapshotObsoleteError);
    },
  );
});

describe("getCatalogLocationSource", () => {
  it.each(["missing-inputs", undefined] as const)(
    "leaves out ready locations whose join is %s",
    (joinState) => {
      expect(
        getCatalogLocationSource({
          datasetId: DATASET_ID,
          joinState,
          locations: READY_CATALOG,
        }),
      ).toBeUndefined();
    },
  );

  it.each(["unread-settings", "unread-rows", "broken"] as const)(
    "leaves out a dataset whose locations are %s",
    (state) => {
      expect(
        getCatalogLocationSource({
          datasetId: DATASET_ID,
          joinState: "joined",
          locations: {
            ...READY_CATALOG,
            stateByDatasetId: { [DATASET_ID]: state },
          },
        }),
      ).toBeUndefined();
    },
  );
});

describe("collectLoadedLocationSources", () => {
  const locations: DatasetLocationsCatalog = {
    ...NO_DATASET_LOCATIONS,
    stateByDatasetId: { [DATASET_ID]: "unbound", [QUERY_ID]: "unbound" },
  };

  function _rememberQuery(
    virtualSources: readonly VirtualLocationSource[] | "unverified",
  ): void {
    QueryableRelationColumns.remember({
      datasetId: QUERY_ID,
      columns: "all",
      staleAt: undefined,
      virtualSources,
    });
  }

  it("adds the sources behind a nested query to its own", () => {
    _rememberQuery([READY]);
    expect(
      collectLoadedLocationSources({
        datasetIds: [QUERY_ID],
        locations,
        virtualDatasetIds: new Set([QUERY_ID]),
      }),
    ).toEqual({
      isVerified: true,
      sources: [{ datasetId: QUERY_ID, state: "unbound" }, READY],
    });
  });

  it("is unverified when a nested query is", () => {
    _rememberQuery("unverified");
    expect(
      collectLoadedLocationSources({
        datasetIds: [DATASET_ID, QUERY_ID],
        locations,
        virtualDatasetIds: new Set(),
      }).isVerified,
    ).toBe(false);
  });

  it("is unverified when a virtual dataset names no sources", () => {
    expect(
      collectLoadedLocationSources({
        datasetIds: [QUERY_ID],
        locations,
        virtualDatasetIds: new Set([QUERY_ID]),
      }).isVerified,
    ).toBe(false);
  });

  it("is unverified when a dataset's locations could not be read", () => {
    expect(
      collectLoadedLocationSources({
        datasetIds: [SECOND_ID],
        locations,
        virtualDatasetIds: new Set(),
      }),
    ).toEqual({ isVerified: false, sources: [] });
  });
});
