/**
 * Verifies that hosted chat loads workspace schema and saved-map metadata
 * concurrently for map-capable turns and skips map queries otherwise.
 */
import { loadChatTurnInputs } from "@sbfn/chat/PostChatMessages/loadChatTurnInputs/loadChatTurnInputs.ts";
import { describe, expect, it } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest.ts";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";

const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111";
const DATASET_ID = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
const MAP_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

function _deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function _buildTableRows(options: {
  table: string;
  datasetsGate: Promise<void>;
}) {
  if (options.table === "datasets") {
    return options.datasetsGate.then(() => {
      return {
        data: [
          {
            id: DATASET_ID,
            name: "Requests",
            description: null,
            workspace_id: WORKSPACE_ID,
          },
        ],
      };
    });
  }
  if (options.table === "workspaces") {
    return Promise.resolve({ data: { slug: "acme" } });
  }
  if (options.table === "maps") {
    return Promise.resolve({
      data: [
        {
          id: MAP_ID,
          name: "Origins",
          layers: [
            { source: { dataSource: { __type: "Dataset", id: DATASET_ID } } },
          ],
        },
      ],
    });
  }
  return Promise.resolve({ data: [] });
}

function _createQueryChain(resolveRows: () => Promise<{ data: unknown }>) {
  const chain = {
    select: () => {
      return chain;
    },
    eq: () => {
      return chain;
    },
    in: () => {
      return chain;
    },
    order: () => {
      return chain;
    },
    range: () => {
      return chain;
    },
    maybeSingle: () => {
      return chain;
    },
    throwOnError: resolveRows,
  };
  return chain;
}

describe("loadChatTurnInputs", () => {
  it("starts map catalog reads concurrently with workspace schema reads", async () => {
    const datasetsGate = _deferred<void>();
    const startedTables: string[] = [];

    const client = createPartialDoubleForTest<AvaSupabaseClient>({
      from: (table: string) => {
        startedTables.push(table);
        return _createQueryChain(() => {
          return _buildTableRows({ table, datasetsGate: datasetsGate.promise });
        });
      },
    });

    const pending = loadChatTurnInputs({
      supabaseClient: client,
      workspaceId: WORKSPACE_ID,
      app: "dashboards",
      supportsDashboardMaps: true,
    });

    await Promise.resolve();
    expect(startedTables).toContain("datasets");
    expect(startedTables).toContain("maps");
    expect(startedTables).toContain("workspaces");

    datasetsGate.resolve();
    const { schema, dashboardMaps } = await pending;

    expect(schema.datasets).toHaveLength(1);
    expect(dashboardMaps).toEqual({
      status: "available",
      maps: [{ id: MAP_ID, name: "Origins", datasetIds: [DATASET_ID] }],
      links: [
        { datasetId: DATASET_ID, href: `/acme/map?datasetId=${DATASET_ID}` },
      ],
    });
  });

  it("skips map queries for legacy requests and case-manager turns", async () => {
    const queriedTables: string[] = [];
    const client = createPartialDoubleForTest<AvaSupabaseClient>({
      from: (table: string) => {
        queriedTables.push(table);
        const chain = {
          select: () => {
            return chain;
          },
          eq: () => {
            return chain;
          },
          in: () => {
            return chain;
          },
          throwOnError: async () => {
            return { data: [] };
          },
        };
        return chain;
      },
    });

    const legacy = await loadChatTurnInputs({
      supabaseClient: client,
      workspaceId: WORKSPACE_ID,
      app: "dashboards",
      supportsDashboardMaps: false,
    });
    const caseManager = await loadChatTurnInputs({
      supabaseClient: client,
      workspaceId: WORKSPACE_ID,
      app: "case-manager",
      supportsDashboardMaps: true,
    });

    expect(legacy.dashboardMaps).toBeUndefined();
    expect(caseManager.dashboardMaps).toBeUndefined();
    expect(queriedTables).not.toContain("maps");
    expect(queriedTables).not.toContain("workspaces");
  });
});
