/**
 * Verifies that Pi proxy context loading fetches datasets, plugin tools, and
 * v7 map catalogs concurrently and skips map queries for older prompt versions.
 */
import { loadAgentStreamContext } from "@sbfn/chat/PostAgentStream/loadAgentStreamContext/loadAgentStreamContext.ts";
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
      return { data: [{ id: DATASET_ID, name: "Requests" }] };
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

describe("loadAgentStreamContext", () => {
  it.each(["data-agent-v7", "data-agent-v9"] as const)(
    "includes the saved map for %s after dataset, plugin, map, and workspace queries start",
    async (promptId) => {
      const datasetsGate = _deferred<void>();
      const startedTables: string[] = [];

      const client = createPartialDoubleForTest<AvaSupabaseClient>({
        from: (table: string) => {
          startedTables.push(table);
          return _createQueryChain(() => {
            return _buildTableRows({
              table,
              datasetsGate: datasetsGate.promise,
            });
          });
        },
      });

      const pending = loadAgentStreamContext({
        supabaseClient: client,
        workspaceId: WORKSPACE_ID,
        promptId,
        clientMessages: [{ role: "user", content: "Show origins map" }],
        today: "2026-12-21",
      });

      await Promise.resolve();
      expect(startedTables).toContain("datasets");
      expect(startedTables).toContain("plugin_installations");
      expect(startedTables).toContain("maps");
      expect(startedTables).toContain("workspaces");

      datasetsGate.resolve();
      const context = await pending;

      expect(context.systemPrompt).toContain(MAP_ID);
      expect(context.systemPrompt).toContain("Origins");
    },
  );

  it.each(["data-agent-v6", "data-agent-v8"] as const)(
    "skips map queries for %s prompt requests",
    async (promptId) => {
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
            order: () => {
              return chain;
            },
            throwOnError: async () => {
              return { data: [] };
            },
          };
          return chain;
        },
      });

      const context = await loadAgentStreamContext({
        supabaseClient: client,
        workspaceId: WORKSPACE_ID,
        promptId,
        clientMessages: [{ role: "user", content: "Total rows" }],
        today: "2026-12-21",
      });

      expect(context.systemPrompt).not.toContain("<dashboard_maps>");
      expect(queriedTables).not.toContain("maps");
      expect(queriedTables).not.toContain("workspaces");
    },
  );
});
