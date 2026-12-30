import { describe, expect, it, vi } from "vitest";
import { createGeocodingAllowanceClient } from "@/clients/datasets/GeocodingAllowanceClient/GeocodingAllowanceClient";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ServerApiClient } from "$/ServerApiClient";

const WORKSPACE_ID = "c2100001-0000-4000-8000-000000000001" as Workspace.Id;

function _createServerApi(rows: unknown): {
  serverApi: ServerApiClient;
  rpc: ReturnType<typeof vi.fn>;
} {
  const rpc = vi.fn().mockResolvedValue(rows);
  return { serverApi: { rpc, invokeFunction: vi.fn() }, rpc };
}

describe("GeocodingAllowanceClient.get", () => {
  it("passes the given workspace id to rpc_workspaces__get_geocoding_allowance", async () => {
    const { serverApi, rpc } = _createServerApi([
      { monthly_allowance: 500, used_this_month: 150, remaining: 350 },
    ]);
    const client = createGeocodingAllowanceClient({
      getServerApi: () => {
        return serverApi;
      },
    });
    await client.get({ workspaceId: WORKSPACE_ID });
    expect(rpc).toHaveBeenCalledWith(
      "rpc_workspaces__get_geocoding_allowance",
      {
        p_workspace_id: WORKSPACE_ID,
      },
    );
  });

  it("returns the allowance, the use this month, and what is left", async () => {
    const { serverApi } = _createServerApi([
      { monthly_allowance: 5000, used_this_month: 1200, remaining: 3800 },
    ]);
    const client = createGeocodingAllowanceClient({
      getServerApi: () => {
        return serverApi;
      },
    });
    expect(await client.get({ workspaceId: WORKSPACE_ID })).toEqual({
      monthlyAllowance: 5000,
      usedThisMonth: 1200,
      remaining: 3800,
    });
  });

  it("throws when the allowance read returns no row", async () => {
    const { serverApi } = _createServerApi([]);
    const client = createGeocodingAllowanceClient({
      getServerApi: () => {
        return serverApi;
      },
    });
    await expect(client.get({ workspaceId: WORKSPACE_ID })).rejects.toThrow(
      "rpc_workspaces__get_geocoding_allowance returned no row",
    );
  });
});
