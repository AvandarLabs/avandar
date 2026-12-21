import { createClient } from "@supabase/supabase-js";
import type { JobServerEnv } from "@job-server/readJobServerEnv/readJobServerEnv";
import type { Database } from "$/types/database.types";

/** A service-role Supabase client. It bypasses RLS. */
export type JobServerSupabaseClient = ReturnType<
  typeof createClient<Database>
>;

/** Creates the job server's service-role Supabase client. */
export function createJobServerSupabaseClient(
  env: Readonly<Pick<JobServerEnv, "supabaseSecretKey" | "supabaseUrl">>,
): JobServerSupabaseClient {
  return createClient<Database>(env.supabaseUrl, env.supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
