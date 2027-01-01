import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { expireRestoredRows } from "@/lib/datasetLocations/expireRestoredRows/expireRestoredRows";
import { RAW_SQL_KEY_MARKER } from "@/views/DataExplorerApp/useDataQuery/isWorkspaceRawSqlDataQueryKey";
import {
  DATASET_LIST_KEY,
  LOCATED_KEYS,
  OTHER_WORKSPACE_ID,
  WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import type { QueryKey } from "@tanstack/react-query";

const READ_AT = 1_700_000_000_000;

function _makeDataQueryKey(queryAuth: Readonly<Record<string, string>>) {
  return [queryAuth, "query", RAW_SQL_KEY_MARKER, "SELECT 1"];
}

/** When the query's answer counts as read, once its cache was restored. */
function _getReadTimeAfterRestore(queryKey: QueryKey): number | undefined {
  const queryClient = new QueryClient();
  queryClient.setQueryData(queryKey, "saved", { updatedAt: READ_AT });
  expireRestoredRows(queryClient);
  expect(queryClient.getQueryData(queryKey)).toBe("saved");
  return queryClient.getQueryState(queryKey)?.dataUpdatedAt;
}

describe("expireRestoredRows", () => {
  it.each([
    ["a row query", LOCATED_KEYS.rows],
    ["a row count", LOCATED_KEYS.count],
    ["a map layer", LOCATED_KEYS.map],
    ["a map's feature list", LOCATED_KEYS.featureList],
    ["a map's feature count", LOCATED_KEYS.featureCount],
    ["a map's time range", LOCATED_KEYS.timeExtent],
    ["another workspace's map layer", [OTHER_WORKSPACE_ID, "mapLayerData"]],
    [
      "a workspace's data query",
      _makeDataQueryKey({ auth: "workspace", workspaceId: WORKSPACE_ID }),
    ],
  ])("forgets when %s was read", (_name, queryKey) => {
    expect(_getReadTimeAfterRestore(queryKey)).toBe(0);
  });

  it.each([
    ["a dataset list", DATASET_LIST_KEY],
    ["a dataset's record", LOCATED_KEYS.dataset],
    ["a dataset's columns", LOCATED_KEYS.columns],
    ["a public chart", _makeDataQueryKey({ auth: "public" })],
    [
      "a chart published to a workspace",
      _makeDataQueryKey({ auth: "workspace_published" }),
    ],
  ])("keeps when %s was read", (_name, queryKey) => {
    expect(_getReadTimeAfterRestore(queryKey)).toBe(READ_AT);
  });
});
