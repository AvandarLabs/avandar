import { z } from "zod";
import { AvaSupabase } from "$/db/supabase/AvaSupabase";

const UUID_SCHEMA = z.uuid();

/**
 * Reads one saved map's id and name using caller RLS and an explicit
 * workspace filter. Used before placing, previewing, or confirming a Map
 * block from chat; validates `mapId` as a UUID first and fails closed on
 * missing records, denied access, or query errors.
 */
export async function readChatMap(
  options: Readonly<{ workspaceId: string; mapId: string }>,
): Promise<{ id: string; name: string } | undefined> {
  if (!options.workspaceId || !UUID_SCHEMA.safeParse(options.mapId).success) {
    return undefined;
  }
  try {
    const { data } = await AvaSupabase.db()
      .from("maps")
      .select("id, name")
      .eq("workspace_id", options.workspaceId)
      .eq("id", options.mapId)
      .maybeSingle()
      .throwOnError();
    if (!data || typeof data.id !== "string" || typeof data.name !== "string") {
      return undefined;
    }
    return { id: data.id, name: data.name };
  } catch {
    return undefined;
  }
}
