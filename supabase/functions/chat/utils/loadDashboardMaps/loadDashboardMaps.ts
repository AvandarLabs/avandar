import { DashboardMaps } from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import type {
  DashboardMapContext,
  DashboardMapRow,
} from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";

/** Page size for reading workspace maps within PostgREST's default row cap. */
export const MAPS_PAGE_SIZE = 1000;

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

async function _readMapPages(options: {
  supabaseClient: AvaSupabaseClient;
  workspaceId: string;
  offset: number;
  accumulated: readonly DashboardMapRow[];
}): Promise<readonly DashboardMapRow[]> {
  const { data } = await options.supabaseClient
    .from("maps")
    .select("id, name, layers:config->layers")
    .eq("workspace_id", options.workspaceId)
    .order("id")
    .range(options.offset, options.offset + MAPS_PAGE_SIZE - 1)
    .throwOnError();
  const page = (data ?? []) as readonly DashboardMapRow[];
  const accumulatedRows = [...options.accumulated, ...page];
  if (page.length < MAPS_PAGE_SIZE) {
    return accumulatedRows;
  }
  return _readMapPages({
    supabaseClient: options.supabaseClient,
    workspaceId: options.workspaceId,
    offset: options.offset + MAPS_PAGE_SIZE,
    accumulated: accumulatedRows,
  });
}

async function _readWorkspaceMaps(
  options: Readonly<{ supabaseClient: AvaSupabaseClient; workspaceId: string }>,
): Promise<readonly DashboardMapRow[] | undefined> {
  try {
    return await _readMapPages({
      supabaseClient: options.supabaseClient,
      workspaceId: options.workspaceId,
      offset: 0,
      accumulated: [],
    });
  } catch (error) {
    console.error("Could not read saved maps for dashboard chat", error);
    return undefined;
  }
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
  const [workspaceSlug, rows] = await Promise.all([
    _readWorkspaceSlug({
      supabaseClient: options.supabaseClient,
      workspaceId: options.workspaceId,
    }),
    _readWorkspaceMaps({
      supabaseClient: options.supabaseClient,
      workspaceId: options.workspaceId,
    }),
  ]);
  return DashboardMaps.fromRows({
    rows,
    datasets: options.datasets,
    workspaceSlug,
  });
}
