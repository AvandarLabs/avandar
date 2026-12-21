import { fetchWorkspaceSchema } from "@sbfn/chat/PostChatMessages/schema/fetchWorkspaceSchema.ts";
import {
  fetchDashboardMapCatalog,
  makeDashboardMapContextFromCatalog,
} from "@sbfn/chat/utils/loadDashboardMaps/loadDashboardMaps.ts";
import type { DashboardMapContext } from "$/agent/dashboardMaps/DashboardMaps/DashboardMaps.ts";
import type { ChatPageContext } from "$/models/chat/ChatPageContext/ChatPageContext.ts";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";
import type { WorkspaceChatSchema } from "@sbfn/chat/PostChatMessages/schema/fetchWorkspaceSchema.ts";

/**
 * Loads the workspace schema and, for map-capable non-case-manager turns,
 * fetches the workspace map catalog concurrently before joining both results.
 *
 * Called by `PostChatMessages` only after consent verification passes.
 */
export async function loadChatTurnInputs(
  options: Readonly<{
    supabaseClient: AvaSupabaseClient;
    workspaceId: string;
    app: ChatPageContext.ChatApp;
    supportsDashboardMaps?: boolean;
  }>,
): Promise<{
  schema: WorkspaceChatSchema;
  dashboardMaps: DashboardMapContext | undefined;
}> {
  const shouldLoadMaps =
    options.supportsDashboardMaps === true && options.app !== "case-manager";
  const [schema, catalog] = await Promise.all([
    fetchWorkspaceSchema({
      supabaseClient: options.supabaseClient,
      workspaceId: options.workspaceId,
    }),
    shouldLoadMaps
      ? fetchDashboardMapCatalog({
          supabaseClient: options.supabaseClient,
          workspaceId: options.workspaceId,
        })
      : Promise.resolve(undefined),
  ]);
  return {
    schema,
    dashboardMaps: catalog
      ? makeDashboardMapContextFromCatalog({
          catalog,
          datasets: schema.datasets,
        })
      : undefined,
  };
}
