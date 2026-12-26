import { createServiceClient } from "@avandar/clients";
import { withLogger } from "@avandar/logger";
import { withQueryHooks } from "@avandar/query-hooks";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { PublishSettings } from "$/models/DataPage/publishing/PublishSettings/PublishSettings";
import { PublishSettingsConflictError } from "./PublishSettingsConflictError";
import { PublishSettingsUnreadableError } from "./PublishSettingsUnreadableError";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types";
import type { Json } from "$/types/database.types";
import type { ServiceClient } from "@avandar/clients";

/** Settings and their concurrency token, for a publish or share dialog. */
export type SavedPublishSettings = {
  settings: PublishSettings.T;
  updatedAt: string | undefined;
};
type GetParams = { dashboardId: Dashboard.Id };
type SaveParams = GetParams & {
  settings: PublishSettings.T;
  expectedUpdatedAt: string | undefined;
};
type Client = ServiceClient<"PublishSettingsClient"> & {
  getPublishSettings(params: GetParams): Promise<SavedPublishSettings>;
  savePublishSettings(params: SaveParams): Promise<SavedPublishSettings>;
};

type SettingsRow = { settings: Json; updated_at: string };
function readRow(row: SettingsRow): SavedPublishSettings {
  const result = PublishSettings.fromJson(row.settings);
  if (result.status === "unreadable") {
    throw new PublishSettingsUnreadableError(result.reason);
  }
  return { settings: result.settings, updatedAt: row.updated_at };
}

async function getPublishSettings(
  dbClient: AvaSupabaseDBClient,
  { dashboardId }: GetParams,
): Promise<SavedPublishSettings> {
  const { data, error } = await dbClient
    .from("data_pages__publish_settings")
    .select("settings, updated_at")
    .eq("data_page_id", dashboardId)
    .maybeSingle();
  if (error) {
    throw error;
  }
  return data === null
    ? { settings: PublishSettings.makeEmpty(), updatedAt: undefined }
    : readRow(data);
}

async function savePublishSettings(
  dbClient: AvaSupabaseDBClient,
  { dashboardId, settings, expectedUpdatedAt }: SaveParams,
): Promise<SavedPublishSettings> {
  const table = dbClient.from("data_pages__publish_settings");
  const json = settings as Json;
  const { data, error } =
    expectedUpdatedAt === undefined
      ? await table
          .insert({ data_page_id: dashboardId, settings: json })
          .select("settings, updated_at")
          .maybeSingle()
      : await table
          .update({ settings: json })
          .eq("data_page_id", dashboardId)
          .eq("updated_at", expectedUpdatedAt)
          .select("settings, updated_at")
          .maybeSingle();
  if (error?.code === "23505" || (!error && data === null)) {
    throw new PublishSettingsConflictError(dashboardId);
  }
  if (error) {
    throw error;
  }
  return readRow(data);
}

function createPublishSettingsClient() {
  const dbClient = AvaSupabase.db();
  const base = createServiceClient("PublishSettingsClient");
  return withLogger(base, () => {
    const client: Client = {
      ...base,
      getPublishSettings: (params) => {
        return getPublishSettings(dbClient, params);
      },
      savePublishSettings: (params) => {
        return savePublishSettings(dbClient, params);
      },
    };
    const hooks = withQueryHooks(client, {
      queryFns: ["getPublishSettings"],
      mutationFns: ["savePublishSettings"],
    });
    return {
      ...hooks,
      useGetPublishSettings: (
        params: Parameters<typeof hooks.useGetPublishSettings>[0],
      ) => {
        return hooks.useGetPublishSettings({
          ...params,
          useQueryOptions: {
            ...params.useQueryOptions,
            staleTime: 0,
            gcTime: 0,
            refetchOnMount: "always",
            meta: { ...params.useQueryOptions?.meta, persist: false },
          },
        });
      },
    };
  });
}

/** Reads and saves dashboard publish settings with concurrency checks. */
export const PublishSettingsClient = createPublishSettingsClient();
