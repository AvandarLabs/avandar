import { buildDataAgentProxyContext } from "@sbfn/chat/PostAgentStream/buildDataAgentProxyContext.ts";
import { loadDataAgentDatasets } from "@sbfn/chat/PostAgentStream/loadDataAgentDatasets.ts";
import { loadInstalledPluginAiTools } from "@sbfn/chat/PostAgentStream/loadInstalledPluginAiTools.ts";
import {
  fetchDashboardMapCatalog,
  makeDashboardMapContextFromCatalog,
} from "@sbfn/chat/utils/loadDashboardMaps/loadDashboardMaps.ts";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools.ts";
import type { Context } from "@earendil-works/pi-ai";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";

type LoadAgentStreamContextOptions = {
  supabaseClient: AvaSupabaseClient;
  workspaceId: string;
  promptId: DataAgentPromptId;
  clientMessages: readonly unknown[];
  today?: string;
};

/**
 * Loads workspace datasets, active plugin tools, and (for v7) the saved-map
 * catalog concurrently, then joins them into the authoritative proxy context.
 *
 * Called by `PostAgentStream` after role and payload size checks pass.
 */
export async function loadAgentStreamContext(
  options: Readonly<LoadAgentStreamContextOptions>,
): Promise<Context> {
  const [datasets, pluginTools, catalog] = await Promise.all([
    loadDataAgentDatasets({
      supabaseClient: options.supabaseClient,
      workspaceId: options.workspaceId,
    }),
    loadInstalledPluginAiTools({
      supabaseClient: options.supabaseClient,
      workspaceId: options.workspaceId,
    }),
    options.promptId === "data-agent-v7"
      ? fetchDashboardMapCatalog({
          supabaseClient: options.supabaseClient,
          workspaceId: options.workspaceId,
        })
      : Promise.resolve(undefined),
  ]);
  const dashboardMaps = catalog
    ? makeDashboardMapContextFromCatalog({ catalog, datasets })
    : undefined;
  return buildDataAgentProxyContext({
    clientMessages: options.clientMessages,
    datasets,
    today: options.today ?? new Date().toISOString().slice(0, 10),
    promptId: options.promptId,
    pluginTools,
    dashboardMaps,
  });
}
