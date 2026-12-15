import type { Database } from "$/types/database.types.ts";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Public type for ava supabase db client. */
export type AvaSupabaseDBClient = SupabaseClient<Database>;
