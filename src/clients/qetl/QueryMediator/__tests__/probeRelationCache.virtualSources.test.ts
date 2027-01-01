/** Tests which loaded views of virtual datasets `probeRelationCache` serves. */

import { beforeEach, expect, it, vi } from "vitest";
import { probeRelationCache } from "@/clients/qetl/QueryMediator/getRelationSources";
import { QueryableRelationColumns } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualLocationSource } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { LoadedVirtualSources } from "@/clients/qetl/QueryMediator/QueryableRelationColumns/QueryableRelationColumns";

const UPLOAD_ID = "66666666-6666-4666-8666-666666666666" as Dataset.Id;
const QUERY_ID = "77777777-7777-4777-8777-777777777777" as Dataset.Id;
const UNBOUND: VirtualLocationSource = {
  datasetId: UPLOAD_ID,
  state: "unbound",
};
const READY: VirtualLocationSource = {
  datasetId: UPLOAD_ID,
  state: "ready",
  bindingRevision: "settings-1",
  stamp: "matches-1",
  joinState: "joined",
};

const { getTableOrViewNamesMock } = vi.hoisted(() => {
  return { getTableOrViewNamesMock: vi.fn() };
});

vi.mock("@/clients/DuckDbClient/DuckDbClient", () => {
  return { DuckDbClient: { getTableOrViewNames: getTableOrViewNamesMock } };
});

function _rememberView({
  datasetId,
  virtualSources,
}: {
  datasetId: Dataset.Id;
  virtualSources?: LoadedVirtualSources;
}): void {
  QueryableRelationColumns.remember({
    datasetId,
    columns: "all",
    staleAt: undefined,
    virtualSources,
  });
}

async function _probe(
  options: Readonly<{
    current: VirtualLocationSource;
    virtualDatasetIds?: readonly Dataset.Id[];
  }>,
) {
  const readCurrent = vi.fn(async () => {
    return new Map([[options.current.datasetId, options.current]]);
  });
  const missing = await probeRelationCache(
    [UPLOAD_ID, QUERY_ID],
    {},
    undefined,
    {
      readCurrent,
      virtualDatasetIds: new Set(options.virtualDatasetIds ?? [QUERY_ID]),
    },
  );
  return { missing, readCurrent };
}

beforeEach(() => {
  QueryableRelationColumns.clear();
  getTableOrViewNamesMock.mockResolvedValue([UPLOAD_ID, QUERY_ID]);
  _rememberView({ datasetId: UPLOAD_ID });
});

it("serves a virtual view whose sources are unchanged", async () => {
  _rememberView({ datasetId: QUERY_ID, virtualSources: [UNBOUND] });
  const { missing, readCurrent } = await _probe({ current: UNBOUND });
  expect(missing).toEqual([]);
  expect(readCurrent).toHaveBeenCalledExactlyOnceWith([UNBOUND]);
});

it("misses a virtual view once its source gains locations", async () => {
  _rememberView({ datasetId: QUERY_ID, virtualSources: [UNBOUND] });
  expect((await _probe({ current: READY })).missing).toEqual([QUERY_ID]);
});

it.each(["unverified", undefined] as const)(
  "misses a virtual view whose sources are %s",
  async (virtualSources) => {
    _rememberView({ datasetId: QUERY_ID, virtualSources: virtualSources });
    expect((await _probe({ current: UNBOUND })).missing).toEqual([QUERY_ID]);
  },
);

it("misses a cached virtual view when its source gains locations even if absent from virtual dataset IDs", async () => {
  _rememberView({ datasetId: QUERY_ID, virtualSources: [UNBOUND] });
  const { missing } = await _probe({ current: READY, virtualDatasetIds: [] });
  expect(missing).toEqual([QUERY_ID]);
});

it("serves datasets that are not virtual without reading sources", async () => {
  _rememberView({ datasetId: QUERY_ID });
  const { missing, readCurrent } = await _probe({
    current: READY,
    virtualDatasetIds: [],
  });
  expect(missing).toEqual([]);
  expect(readCurrent).not.toHaveBeenCalled();
});
