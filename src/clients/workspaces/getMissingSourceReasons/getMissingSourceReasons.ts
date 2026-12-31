import { z } from "zod";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { Logger } from "@/utils/Logger";

/**
 * Classifies unreadable sources for a workspace member, for example when a
 * page block cannot load its data. Failures leave every source restricted so
 * an unavailable check never tells the author that their data was deleted.
 */
export async function getMissingSourceReasons(
  options: Readonly<{
    workspaceId: string;
    datasetIds: readonly string[];
    mapIds: readonly string[];
  }>,
): Promise<ReadonlyMap<string, "deleted" | "restricted">> {
  const reasons = new Map<string, "deleted" | "restricted">(
    [...options.datasetIds, ...options.mapIds].map((id) => {
      return [id, "restricted"];
    }),
  );
  if (reasons.size === 0) {
    return reasons;
  }

  try {
    const { data } = await AvaSupabase.db()
      .rpc("rpc_workspaces__get_missing_source_reasons", {
        p_workspace_id: options.workspaceId,
        p_dataset_ids: [...options.datasetIds],
        p_map_ids: [...options.mapIds],
      })
      .throwOnError();
    const rows = z
      .array(
        z.object({
          source_id: z.string(),
          reason: z.enum(["deleted", "restricted"]),
        }),
      )
      .parse(data);
    rows.forEach((row) => {
      if (reasons.has(row.source_id)) {
        reasons.set(row.source_id, row.reason);
      }
    });
  } catch (error) {
    Logger.error(error, {
      devMsg: "Reading missing source reasons failed",
    });
  }

  return reasons;
}
