import { createClient, PostgrestError } from "@supabase/supabase-js";

/** Creates a Supabase client whose requests go through the supplied test double. */
export function createSupabaseClientForTest(fetchImpl: typeof fetch) {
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
