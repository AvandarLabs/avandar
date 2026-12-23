import { DashboardMaps } from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import type {
  DashboardMapContext,
  DashboardMapRow,
  ProjectedDashboardMapRow,
} from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";

/** Page size for reading workspace maps within PostgREST's default row cap. */
export const MAPS_PAGE_SIZE = 1000;

/**
 * Maximum map pages scanned per chat turn before degrading to unavailable so
 * oversized workspaces stay bounded and never return a partial map list.
 */
export const MAX_DASHBOARD_MAP_SCAN_PAGES = 3;

const MAX_PROJECTED_MAP_ROWS = 2000;

/** Workspace slug and projected map rows fetched independently of datasets. */
export type DashboardMapCatalog = {
  workspaceSlug: string | undefined;
  rows: readonly ProjectedDashboardMapRow[] | undefined;
  overflowed: boolean;
};

type ReadMapPagesResult = {
  rows: readonly ProjectedDashboardMapRow[];
  overflowed: boolean;
};

async function _readWorkspaceSlug(
  options: Readonly<{ supabaseClient: AvaSupabaseClient; workspaceId: string }>,
): Promise<string | undefined> {
  try {
    const { data } = await options.supabaseClient
      .from("workspaces")
      .select("slug")
      .eq("id", options.workspaceId)
      .maybeSingle()
      .throwOnError();
    return typeof data?.slug === "string" ? data.slug : undefined;
  } catch (error) {
    console.error("Could not read workspace slug for dashboard maps", error);
    return undefined;
  }
}

function _appendProjectedPage(options: {
  page: readonly DashboardMapRow[];
  collected: ProjectedDashboardMapRow[];
}): boolean {
  let exceededRowCap = false;
  options.page.forEach((row) => {
    if (exceededRowCap) {
      return;
    }
    const projected = DashboardMaps.makeProjectedRowFromMapRow(row);
    if (!projected) {
      return;
    }
    if (options.collected.length >= MAX_PROJECTED_MAP_ROWS) {
      exceededRowCap = true;
      return;
    }
    options.collected.push(projected);
  });
  return exceededRowCap;
}

async function _readMapPages(
  options: Readonly<{
    supabaseClient: AvaSupabaseClient;
    workspaceId: string;
    pageIndex: number;
    collected: ProjectedDashboardMapRow[];
  }>,
): Promise<ReadMapPagesResult> {
  const offset = options.pageIndex * MAPS_PAGE_SIZE;
  const { data } = await options.supabaseClient
    .from("maps")
    .select("id, name, layers:config->layers")
    .eq("workspace_id", options.workspaceId)
    .order("id")
    .range(offset, offset + MAPS_PAGE_SIZE - 1)
    .throwOnError();
  const page: readonly DashboardMapRow[] = data ?? [];
  if (_appendProjectedPage({ page, collected: options.collected })) {
    return { rows: [], overflowed: true };
  }
  if (page.length < MAPS_PAGE_SIZE) {
    return { rows: options.collected, overflowed: false };
  }
  if (options.pageIndex + 1 >= MAX_DASHBOARD_MAP_SCAN_PAGES) {
    return { rows: [], overflowed: true };
  }
  return _readMapPages({
    supabaseClient: options.supabaseClient,
    workspaceId: options.workspaceId,
    pageIndex: options.pageIndex + 1,
    collected: options.collected,
  });
}

async function _readWorkspaceMaps(
  options: Readonly<{ supabaseClient: AvaSupabaseClient; workspaceId: string }>,
): Promise<ReadMapPagesResult | undefined> {
  try {
    return await _readMapPages({
      supabaseClient: options.supabaseClient,
      workspaceId: options.workspaceId,
      pageIndex: 0,
      collected: [],
    });
  } catch (error) {
    console.error("Could not read saved maps for dashboard chat", error);
    return undefined;
  }
}

/**
 * Fetches the workspace slug and bounded saved-map rows for chat.
 *
 * Use it wherever a hosted chat turn needs the saved-map catalog, such as
 * an agent-stream request or a dashboard chat message.
 */
export async function fetchDashboardMapCatalog(
  options: Readonly<{
    supabaseClient: AvaSupabaseClient;
    workspaceId: string;
  }>,
): Promise<DashboardMapCatalog> {
  const [workspaceSlug, readResult] = await Promise.all([
    _readWorkspaceSlug(options),
    _readWorkspaceMaps(options),
  ]);
  return {
    workspaceSlug,
    rows: readResult?.rows,
    overflowed: readResult?.overflowed ?? false,
  };
}

/**
 * Joins a fetched map catalog with the datasets the caller can read.
 *
 * Use it wherever a fetched catalog must keep only readable datasets, such
 * as building hosted chat context for a map-capable turn.
 */
export function makeDashboardMapContextFromCatalog(
  options: Readonly<{
    catalog: DashboardMapCatalog;
    datasets: ReadonlyArray<{ id: string; name: string }>;
  }>,
): DashboardMapContext {
  return DashboardMaps.makeContextFromProjectedRows({
    rows: options.catalog.rows,
    datasets: options.datasets,
    workspaceSlug: options.catalog.workspaceSlug,
    overflowed: options.catalog.overflowed,
  });
}

/**
 * Loads the caller's readable saved maps and workspace Maps links for
 * dashboard chat discovery, explicitly filtered to `workspaceId`. Failures in
 * the slug or map query are isolated so a failed map read returns
 * `status: "unavailable"` instead of an empty list.
 */
export async function loadDashboardMaps(
  options: Readonly<{
    supabaseClient: AvaSupabaseClient;
    workspaceId: string;
    datasets: ReadonlyArray<{ id: string; name: string }>;
  }>,
): Promise<DashboardMapContext> {
  const catalog = await fetchDashboardMapCatalog({
    supabaseClient: options.supabaseClient,
    workspaceId: options.workspaceId,
  });
  return makeDashboardMapContextFromCatalog({
    catalog,
    datasets: options.datasets,
  });
}
