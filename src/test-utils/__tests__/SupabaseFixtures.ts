import { createClient, PostgrestError } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

/** Sends Supabase requests through the supplied test fetch. */
function _createClient(fetchImpl: typeof fetch): SupabaseClient {
  return createClient("https://api.example.test", "test-key", {
    global: { fetch: fetchImpl },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Creates the SDK error used by refusal fixtures. */
function _createPostgrestError(
  context: ConstructorParameters<typeof PostgrestError>[0],
): PostgrestError {
  return new PostgrestError(context);
}

/** Supplies real SDK objects to tests with local or injected transport. */
export const SupabaseFixtures = {
  /**
   * Creates a Supabase client that sends requests through the supplied test
   * fetch.
   */
  createClient: _createClient,
  /** Creates the SDK error used by refusal tests. */
  createPostgrestError: _createPostgrestError,
};
