/**
 * Tests caller-scoped workspace map loading, explicit workspace filtering,
 * pagination, and isolated failure handling.
 */
import {
  fetchDashboardMapCatalog,
  loadDashboardMaps,
  makeDashboardMapContextFromCatalog,
  MAPS_PAGE_SIZE,
  MAX_DASHBOARD_MAP_SCAN_PAGES,
} from "@sbfn/chat/utils/loadDashboardMaps/loadDashboardMaps.ts";
import { describe, expect, it } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest.ts";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";

const WORKSPACE_A = "11111111-1111-4111-8111-111111111111";
const WORKSPACE_B = "22222222-2222-4222-8222-222222222222";
const M1 = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const M2 = "aaaaaaaa-2222-4222-8222-aaaaaaaaaaaa";
const M3 = "aaaaaaaa-3333-4333-8333-aaaaaaaaaaaa";
const D1 = "bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb";
const D2 = "cccccccc-3333-4333-8333-cccccccccccc";
const PRIVATE_ID = "eeeeeeee-5555-4555-8555-eeeeeeeeeeee";

type RecordedQuery = {
  table: string;
  select: string;
  eqFilters: Array<{ column: string; value: string }>;
  orderColumn?: string;
  range?: { from: number; to: number };
};

type FakeMapRow = {
  id: string;
  name: string;
  workspace_id: string;
  layers: unknown;
};

type FakeClientOptions = {
  workspaceSlugs?: Record<string, string | null>;
  workspaceError?: Error;
  mapRows?: readonly FakeMapRow[];
  mapPages?: ReadonlyArray<{ rows: readonly FakeMapRow[] } | { error: Error }>;
  mapError?: Error;
};

function _buildWorkspaceQueryResult(params: {
  options: FakeClientOptions;
  record: RecordedQuery;
}): { data: { slug: string | null } | null } {
  if (params.options.workspaceError) {
    throw params.options.workspaceError;
  }
  const idFilter = params.record.eqFilters.find((filter) => {
    return filter.column === "id";
  });
  const slug = idFilter
    ? params.options.workspaceSlugs?.[idFilter.value]
    : undefined;
  return { data: slug === undefined ? null : { slug } };
}

function _buildMapQueryResult(params: {
  options: FakeClientOptions;
  record: RecordedQuery;
  pageState: { index: number };
}): { data: readonly FakeMapRow[] } {
  if (params.options.mapError) {
    throw params.options.mapError;
  }
  const wsFilter = params.record.eqFilters.find((filter) => {
    return filter.column === "workspace_id";
  });
  const filterByWorkspace = (rows: readonly FakeMapRow[]) => {
    return wsFilter
      ? rows.filter((row) => {
          return row.workspace_id === wsFilter.value;
        })
      : rows;
  };
  if (params.options.mapPages) {
    const page = params.options.mapPages[params.pageState.index];
    params.pageState.index += 1;
    if (!page) {
      return { data: [] };
    }
    if ("error" in page) {
      throw page.error;
    }
    return { data: filterByWorkspace(page.rows) };
  }
  const scoped = filterByWorkspace(params.options.mapRows ?? []);
  const sliced = params.record.range
    ? scoped.slice(params.record.range.from, params.record.range.to + 1)
    : scoped;
  return { data: sliced };
}

/**
 * Returns rows from all workspaces unless `.eq("workspace_id", ...)` is passed,
 * simulating an owner who can read maps in multiple workspaces.
 */
function _createClient(options: FakeClientOptions): {
  client: AvaSupabaseClient;
  queries: RecordedQuery[];
} {
  const queries: RecordedQuery[] = [];
  const pageState = { index: 0 };

  const client = createPartialDoubleForTest<AvaSupabaseClient>({
    from: (table: string) => {
      const record: RecordedQuery = { table, select: "", eqFilters: [] };
      const chain = {
        select: (columns: string) => {
          record.select = columns;
          return chain;
        },
        eq: (column: string, value: string) => {
          record.eqFilters.push({ column, value });
          return chain;
        },
        order: (column: string) => {
          record.orderColumn = column;
          return chain;
        },
        range: (from: number, to: number) => {
          record.range = { from, to };
          return chain;
        },
        maybeSingle: () => {
          return chain;
        },
        throwOnError: async () => {
          queries.push(record);
          if (table === "workspaces") {
            return _buildWorkspaceQueryResult({ options, record });
          }
          if (table === "maps") {
            return _buildMapQueryResult({ options, record, pageState });
          }
          return { data: null };
        },
      };
      return chain;
    },
  });

  return { client, queries };
}

describe("loadDashboardMaps", () => {
  it("filters maps explicitly to the active workspace and projects only id, name, and layers", async () => {
    const { client, queries } = _createClient({
      workspaceSlugs: { [WORKSPACE_A]: "north team", [WORKSPACE_B]: "other" },
      mapRows: [
        {
          id: M1,
          name: "Origins",
          workspace_id: WORKSPACE_A,
          layers: [{ source: { dataSource: { __type: "Dataset", id: D1 } } }],
        },
        {
          id: M2,
          name: "Other Workspace Map",
          workspace_id: WORKSPACE_B,
          layers: [{ source: { dataSource: { __type: "Dataset", id: D1 } } }],
        },
        {
          id: M3,
          name: "Blocked By Unreadable Boundary",
          workspace_id: WORKSPACE_A,
          layers: [
            {
              source: { dataSource: { __type: "Dataset", id: D1 } },
              geoBinding: {
                type: "joinToBoundaries",
                boundary: { datasetId: PRIVATE_ID },
              },
            },
          ],
        },
      ],
    });

    const context = await loadDashboardMaps({
      supabaseClient: client,
      workspaceId: WORKSPACE_A,
      datasets: [{ id: D1, name: "Requests" }],
    });

    expect(context).toEqual({
      status: "available",
      maps: [{ id: M1, name: "Origins", datasetIds: [D1] }],
      links: [{ datasetId: D1, href: `/north%20team/map?datasetId=${D1}` }],
    });
    expect(queries).toContainEqual({
      table: "workspaces",
      select: "slug",
      eqFilters: [{ column: "id", value: WORKSPACE_A }],
    });
    expect(queries).toContainEqual({
      table: "maps",
      select: "id, name, layers:config->layers",
      eqFilters: [{ column: "workspace_id", value: WORKSPACE_A }],
      orderColumn: "id",
      range: { from: 0, to: MAPS_PAGE_SIZE - 1 },
    });
  });

  it("pages through maps until the final short page", async () => {
    const fullFirstPage: FakeMapRow[] = Array.from(
      { length: MAPS_PAGE_SIZE },
      (_, index) => {
        return {
          id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
          name: `Filler ${index}`,
          workspace_id: WORKSPACE_A,
          layers: [],
        };
      },
    );
    const secondPage: FakeMapRow[] = [
      {
        id: M1,
        name: "Second Page Map",
        workspace_id: WORKSPACE_A,
        layers: [{ source: { dataSource: { __type: "Dataset", id: D2 } } }],
      },
    ];
    const { client, queries } = _createClient({
      workspaceSlugs: { [WORKSPACE_A]: "acme" },
      mapPages: [{ rows: fullFirstPage }, { rows: secondPage }],
    });

    const context = await loadDashboardMaps({
      supabaseClient: client,
      workspaceId: WORKSPACE_A,
      datasets: [{ id: D2, name: "Districts" }],
    });

    expect(context.status).toBe("available");
    expect(context.maps).toEqual([
      { id: M1, name: "Second Page Map", datasetIds: [D2] },
    ]);
    const mapRanges = queries
      .filter((query) => {
        return query.table === "maps";
      })
      .map((query) => {
        return query.range;
      });
    expect(mapRanges).toEqual([
      { from: 0, to: MAPS_PAGE_SIZE - 1 },
      { from: MAPS_PAGE_SIZE, to: MAPS_PAGE_SIZE * 2 - 1 },
    ]);
  });

  it("marks maps unavailable when a later page fails while keeping links", async () => {
    const fullFirstPage: FakeMapRow[] = Array.from(
      { length: MAPS_PAGE_SIZE },
      (_, index) => {
        return {
          id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
          name: `Map ${index}`,
          workspace_id: WORKSPACE_A,
          layers: [{ source: { dataSource: { __type: "Dataset", id: D1 } } }],
        };
      },
    );
    const { client } = _createClient({
      workspaceSlugs: { [WORKSPACE_A]: "north team" },
      mapPages: [{ rows: fullFirstPage }, { error: new Error("timeout") }],
    });

    const context = await loadDashboardMaps({
      supabaseClient: client,
      workspaceId: WORKSPACE_A,
      datasets: [{ id: D1, name: "Requests" }],
    });

    expect(context).toEqual({
      status: "unavailable",
      maps: [],
      links: [{ datasetId: D1, href: `/north%20team/map?datasetId=${D1}` }],
    });
  });

  it("suppresses only links when the workspace slug lookup fails", async () => {
    const { client } = _createClient({
      workspaceError: new Error("workspace lookup failed"),
      mapRows: [
        {
          id: M1,
          name: "Origins",
          workspace_id: WORKSPACE_A,
          layers: [{ source: { dataSource: { __type: "Dataset", id: D1 } } }],
        },
      ],
    });

    const context = await loadDashboardMaps({
      supabaseClient: client,
      workspaceId: WORKSPACE_A,
      datasets: [{ id: D1, name: "Requests" }],
    });

    expect(context).toEqual({
      status: "available",
      maps: [{ id: M1, name: "Origins", datasetIds: [D1] }],
      links: [],
    });
  });

  it("returns unavailable when the maps query fails while keeping links", async () => {
    const { client } = _createClient({
      workspaceSlugs: { [WORKSPACE_A]: "north team" },
      mapError: new Error("permission denied"),
    });

    const context = await loadDashboardMaps({
      supabaseClient: client,
      workspaceId: WORKSPACE_A,
      datasets: [{ id: D1, name: "Requests" }],
    });

    expect(context).toEqual({
      status: "unavailable",
      maps: [],
      links: [{ datasetId: D1, href: `/north%20team/map?datasetId=${D1}` }],
    });
  });

  it("stops at the scan page cap and degrades to unavailable instead of returning a partial list", async () => {
    const fullPages = Array.from(
      { length: MAX_DASHBOARD_MAP_SCAN_PAGES + 1 },
      (_, pageIndex) => {return {
        rows: Array.from({ length: MAPS_PAGE_SIZE }, (_row, rowIndex) => {
          const serial = pageIndex * MAPS_PAGE_SIZE + rowIndex;
          return {
            id: `00000000-0000-4000-8000-${String(serial).padStart(12, "0")}`,
            name: `Map ${serial}`,
            workspace_id: WORKSPACE_A,
            layers:
              serial === 0
                ? [{ source: { dataSource: { __type: "Dataset", id: D1 } } }]
                : [],
          };
        }),
      }},
    );
    const { client, queries } = _createClient({
      workspaceSlugs: { [WORKSPACE_A]: "acme" },
      mapPages: fullPages,
    });
    const context = await loadDashboardMaps({
      supabaseClient: client,
      workspaceId: WORKSPACE_A,
      datasets: [{ id: D1, name: "Requests" }],
    });

    expect(queries.filter((query) => {return query.table === "maps"})).toHaveLength(
      MAX_DASHBOARD_MAP_SCAN_PAGES,
    );
    expect(context).toEqual({
      status: "unavailable",
      maps: [],
      links: [{ datasetId: D1, href: `/acme/map?datasetId=${D1}` }],
    });
  });

  it("supports independent catalog loading joined with datasets afterward", async () => {
    const { client } = _createClient({
      workspaceSlugs: { [WORKSPACE_A]: "acme" },
      mapRows: [
        {
          id: M1,
          name: "Origins",
          workspace_id: WORKSPACE_A,
          layers: [{ source: { dataSource: { __type: "Dataset", id: D1 } } }],
        },
      ],
    });
    const catalog = await fetchDashboardMapCatalog({
      supabaseClient: client,
      workspaceId: WORKSPACE_A,
    });
    expect(
      makeDashboardMapContextFromCatalog({
        catalog,
        datasets: [{ id: D1, name: "Requests" }],
      }),
    ).toEqual({
      status: "available",
      maps: [{ id: M1, name: "Origins", datasetIds: [D1] }],
      links: [{ datasetId: D1, href: `/acme/map?datasetId=${D1}` }],
    });
  });
});
