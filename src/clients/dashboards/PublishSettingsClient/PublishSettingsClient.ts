import {
  awaitSupabaseReadResponse,
  createServiceClient,
} from "@avandar/clients";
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
import type { UseQueryOptions } from "@tanstack/react-query";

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

function readRow(row: {
  settings: Json;
  updated_at: string;
}): SavedPublishSettings {
  const result = PublishSettings.fromJson(row.settings);
  if (result.status === "unreadable") {
    throw new PublishSettingsUnreadableError(result.reason);
  }
  return { settings: result.settings, updatedAt: row.updated_at };
}

async function getPublishSettings({
  dbClient,
  dashboardId,
}: Readonly<
  GetParams & { dbClient: AvaSupabaseDBClient }
>): Promise<SavedPublishSettings> {
  const data = await awaitSupabaseReadResponse<{
    settings: Json;
    updated_at: string;
  } | null>(
    dbClient
      .from("data_pages__publish_settings")
      .select("settings, updated_at")
      .eq("data_page_id", dashboardId)
      .maybeSingle(),
  );
  return data === null
    ? { settings: PublishSettings.makeEmpty(), updatedAt: undefined }
    : readRow(data);
}

async function savePublishSettings({
  dbClient,
  dashboardId,
  settings,
  expectedUpdatedAt,
}: Readonly<
  SaveParams & { dbClient: AvaSupabaseDBClient }
>): Promise<SavedPublishSettings> {
  const parsed = PublishSettings.fromJson(settings);
  if (parsed.status === "unreadable") {
    throw new PublishSettingsUnreadableError(parsed.reason);
  }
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
  if (error?.code === "23505") {
    throw new PublishSettingsConflictError(dashboardId);
  }
  if (error) {
    throw error;
  }
  if (data === null) {
    throw new PublishSettingsConflictError(dashboardId);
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
        return getPublishSettings({ ...params, dbClient });
      },
      savePublishSettings: (params) => {
        return savePublishSettings({ ...params, dbClient });
      },
    };
    const hooks = withQueryHooks(client, {
      queryFns: ["getPublishSettings"],
      mutationFns: ["savePublishSettings"],
    });
    return {
      ...hooks,
      useGetPublishSettings: (
        params: GetParams & {
          useQueryOptions?: Omit<UseQueryOptions, "queryFn" | "queryKey">;
        },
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
