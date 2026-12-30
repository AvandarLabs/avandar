import { buildDataAgentProxyContext } from "@sbfn/chat/PostAgentStream/buildDataAgentProxyContext.ts";
import { loadDataAgentDatasets } from "@sbfn/chat/PostAgentStream/loadDataAgentDatasets.ts";
import { loadInstalledPluginAiTools } from "@sbfn/chat/PostAgentStream/loadInstalledPluginAiTools.ts";
import {
  fetchDashboardMapCatalog,
  makeDashboardMapContextFromCatalog,
} from "@sbfn/chat/utils/loadDashboardMaps/loadDashboardMapsHelpers/loadDashboardMapsHelpers.ts";
import { DASHBOARD_MAP_PROMPT_IDS } from "$/agent/dataAgent/dataAgentTools.ts";
import type { DataAgentPromptId } from "$/agent/dataAgent/dataAgentTools.ts";
import type { Context } from "@earendil-works/pi-ai";
import type { AvaSupabaseClient } from "@sbfn/_shared/supabase.ts";

type LoadAgentStreamContextOptions = {
  supabaseClient: AvaSupabaseClient;
  workspaceId: string;
  promptId: DataAgentPromptId;
  clientMessages: readonly unknown[];
  today?: string;
  conversationDatasetIds?: readonly string[];
};

/**
 * Loads the datasets, plugin tools, and saved maps one agent-stream turn
 * needs. Called by `PostAgentStream`.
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
    DASHBOARD_MAP_PROMPT_IDS.includes(options.promptId)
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
    conversationDatasetIds: options.conversationDatasetIds,
  });
}
