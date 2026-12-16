import { createClient } from "@supabase/supabase-js";
import type { Database } from "$/types/database.types.ts";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Privileged database client authenticated with the service secret. */
export const SupabaseAdmin = createClient<Database>(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SB_SECRET_KEY")!,
);

/** Supabase client typed against the Avandar database schema. */
export type AvaSupabaseClient = SupabaseClient<Database>;

/** Creates a client scoped to the incoming request's authorization. */
export function createSupabaseClient(request: Request): AvaSupabaseClient {
  return createClient<Database>(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SB_PUBLISHABLE_KEY")!,
    {
      global: {
        headers: {
          Authorization: request.headers.get("Authorization")!,
        },
      },
    },
  );
}
