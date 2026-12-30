import { createClient, PostgrestError } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Sends Supabase requests through the supplied test fetch. */
export function createSupabaseClientForTest(
  fetchImpl: typeof fetch,
): SupabaseClient {
  return createClient("https://api.example.test", "test-key", {
    global: { fetch: fetchImpl },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Creates the SDK error used by refusal fixtures. */
export function createPostgrestErrorForTest(
  context: ConstructorParameters<typeof PostgrestError>[0],
): PostgrestError {
  return new PostgrestError(context);
}
