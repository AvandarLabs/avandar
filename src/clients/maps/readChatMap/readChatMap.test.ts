// @vitest-environment happy-dom
/** Tests fresh map eligibility and transport vs denial error handling. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_DASHBOARD_MAP_DATASETS } from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps";
import { readChatMap } from "@/clients/maps/readChatMap/readChatMap";

const { fromMock } = vi.hoisted(() => {
  return { fromMock: vi.fn() };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return { from: fromMock };
      },
    },
  };
});

const WORKSPACE_A = "11111111-1111-4111-8111-111111111111";
const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const D1 = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
const D2 = "cccccccc-3333-4333-8333-cccccccccccc";
const BOUNDARY_D3 = "dddddddd-4444-4444-8444-dddddddddddd";

type QueryRecord = {
  table: string;
  select: string;
  eqCalls: Array<[string, string]>;
  inCalls: Array<[string, readonly string[]]>;
};

function _stubQueries(options: {
  mapResult:
    | { data: { id: string; name: string; layers: unknown } | null }
    | { error: unknown };
  datasetsResult?:
    | { data: Array<{ id: string }> | null }
    | { error: unknown };
}) {
  const queries: QueryRecord[] = [];
  fromMock.mockImplementation((table: string) => {
    const record: QueryRecord = { table, select: "", eqCalls: [], inCalls: [] };
    const chain = {
      select: (columns: string) => {
        record.select = columns;
        return chain;
      },
      eq: (column: string, value: string) => {
        record.eqCalls.push([column, value]);
        return chain;
      },
      in: (column: string, values: readonly string[]) => {
        record.inCalls.push([column, values]);
        return chain;
      },
      maybeSingle: () => {
        return chain;
      },
      throwOnError: async () => {
        queries.push(record);
        const result =
          table === "maps"
            ? options.mapResult
            : (options.datasetsResult ?? { data: [] });
        if ("error" in result) {
          throw result.error;
        }
        return result;
      },
    };
    return chain;
  });
  return queries;
}

beforeEach(() => {
  fromMock.mockReset();
  delete document.documentElement.dataset.avaPlatform;
});

afterEach(() => {
  delete document.documentElement.dataset.avaPlatform;
});

describe("readChatMap", () => {
  it("verifies map layers and all workspace-scoped source and boundary dataset grants", async () => {
    const queries = _stubQueries({
      mapResult: {
        data: {
          id: M1,
          name: "Origins",
          layers: [
            {
              source: { dataSource: { __type: "Dataset", id: D1 } },
              geoBinding: {
                type: "joinToBoundaries",
                boundary: { datasetId: BOUNDARY_D3 },
              },
            },
            { source: { dataSource: { __type: "Dataset", id: D2 } } },
          ],
        },
      },
      datasetsResult: {
        data: [{ id: D1 }, { id: D2 }, { id: BOUNDARY_D3 }],
      },
    });

    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: M1 }),
    ).resolves.toEqual({ kind: "ready", map: { id: M1, name: "Origins" } });

    expect(queries).toEqual([
      {
        table: "maps",
        select: "id, name, layers:config->layers",
        eqCalls: [
          ["workspace_id", WORKSPACE_A],
          ["id", M1],
        ],
        inCalls: [],
      },
      {
        table: "datasets",
        select: "id",
        eqCalls: [["workspace_id", WORKSPACE_A]],
        inCalls: [["id", [D1, D2, BOUNDARY_D3]]],
      },
    ]);
  });

  it("rejects maps with zero dataset associations or any revoked source/boundary dataset", async () => {
    _stubQueries({
      mapResult: { data: { id: M1, name: "Empty Map", layers: [] } },
    });
    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: M1 }),
    ).resolves.toEqual({ kind: "unavailable" });
    expect(fromMock).toHaveBeenCalledTimes(1);

    fromMock.mockReset();
    _stubQueries({
      mapResult: {
        data: {
          id: M1,
          name: "Origins",
          layers: [
            {
              source: { dataSource: { __type: "Dataset", id: D1 } },
              geoBinding: {
                type: "aggregatePointsToBoundaries",
                boundary: { datasetId: BOUNDARY_D3 },
              },
            },
          ],
        },
      },
      datasetsResult: { data: [{ id: D1 }] },
    });
    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: M1 }),
    ).resolves.toEqual({ kind: "unavailable" });
  });

  it("rejects non-UUID map IDs and desktop webview without querying Supabase", async () => {
    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: "not-a-uuid" }),
    ).resolves.toEqual({ kind: "unavailable" });

    document.documentElement.dataset.avaPlatform = "desktop";
    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: M1 }),
    ).resolves.toEqual({ kind: "unavailable" });
    expect(fromMock).not.toHaveBeenCalled();
  });

  it("distinguishes missing/denied access from transport errors", async () => {
    _stubQueries({ mapResult: { data: null } });
    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: M1 }),
    ).resolves.toEqual({ kind: "unavailable" });

    _stubQueries({
      mapResult: {
        error: Object.assign(new Error("permission denied for table maps"), {
          code: "42501",
        }),
      },
    });
    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: M1 }),
    ).resolves.toEqual({ kind: "unavailable" });

    _stubQueries({
      mapResult: { error: new TypeError("Failed to fetch") },
    });
    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: M1 }),
    ).resolves.toEqual({ kind: "network_error" });

    _stubQueries({
      mapResult: {
        data: {
          id: M1,
          name: "Origins",
          layers: [{ source: { dataSource: { __type: "Dataset", id: D1 } } }],
        },
      },
      datasetsResult: { error: new TypeError("Failed to fetch") },
    });
    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: M1 }),
    ).resolves.toEqual({ kind: "network_error" });
  });

  it("verifies 101 readable datasets in bounded chunks and rejects maps over the shared cap", async () => {
    const datasetIds = Array.from({ length: 101 }, (_, index) => {
      return `bbbbbbbb-2222-4222-8222-${String(index).padStart(12, "0")}`;
    });
    const layers = datasetIds.map((id) => {
      return { source: { dataSource: { __type: "Dataset", id } } };
    });
    const chunkQueries: Array<readonly string[]> = [];
    fromMock.mockImplementation((table: string) => {
      let currentInValues: readonly string[] = [];
      const chain = {
        select: () => {
          return chain;
        },
        eq: () => {
          return chain;
        },
        in: (_column: string, values: readonly string[]) => {
          currentInValues = values;
          return chain;
        },
        maybeSingle: () => {
          return chain;
        },
        throwOnError: async () => {
          if (table === "maps") {
            return { data: { id: M1, name: "Wide Map", layers } };
          }
          chunkQueries.push(currentInValues);
          return {
            data: currentInValues.map((id) => {
              return { id };
            }),
          };
        },
      };
      return chain;
    });

    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: M1 }),
    ).resolves.toEqual({ kind: "ready", map: { id: M1, name: "Wide Map" } });
    expect(chunkQueries.map((chunk) => {
      return chunk.length;
    })).toEqual([100, 1]);

    fromMock.mockReset();
    const oversizedLayers = Array.from(
      { length: MAX_DASHBOARD_MAP_DATASETS + 1 },
      (_, index) => {
        return {
          source: {
            dataSource: {
              __type: "Dataset",
              id: `bbbbbbbb-3333-4333-8333-${String(index).padStart(12, "0")}`,
            },
          },
        };
      },
    );
    _stubQueries({
      mapResult: {
        data: { id: M1, name: "Oversized Map", layers: oversizedLayers },
      },
    });
    await expect(
      readChatMap({ workspaceId: WORKSPACE_A, mapId: M1 }),
    ).resolves.toEqual({ kind: "unavailable" });
    expect(fromMock).toHaveBeenCalledTimes(1);
  });
});
