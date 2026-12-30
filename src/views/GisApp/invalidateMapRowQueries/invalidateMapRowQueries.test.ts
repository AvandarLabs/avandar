import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { invalidateMapRowQueries } from "@/views/GisApp/invalidateMapRowQueries/invalidateMapRowQueries";

describe("invalidateMapRowQueries", () => {
  it.each([
    ["layer rows", ["workspace-1", "mapLayerData", "layer-1"]],
    ["time extent", ["mapTimeExtent", "workspace-1", "SELECT 1"]],
    ["feature list", ["mapLayerFeatureList", "workspace-1", "layer-1"]],
    ["feature count", ["mapLayerFeatureCount", "workspace-1", "layer-1"]],
    ["geometry sample", ["geometry-binding-sample", { id: "ds-1" }, ["geom"]]],
  ])("marks a %s query stale", async (_label, queryKey) => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKey, { cached: true });

    await invalidateMapRowQueries(queryClient);

    expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(true);
  });

  it.each([
    ["published map snapshot", ["map-snapshot", "dash-1", "rev-1", "map-1"]],
    ["unrelated", ["DashboardClient", "getAll"]],
  ])("leaves a cached %s query fresh", async (_label, queryKey) => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(queryKey, { cached: true });

    await invalidateMapRowQueries(queryClient);

    expect(queryClient.getQueryState(queryKey)?.isInvalidated).toBe(false);
  });
});
