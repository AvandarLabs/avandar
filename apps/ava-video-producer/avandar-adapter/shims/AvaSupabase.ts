import { createClient } from "@supabase/supabase-js";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types.ts";

const OFFLINE_SUPABASE_URL = "http://127.0.0.1:54321";

let cachedClient: AvaSupabaseDBClient | undefined;

/**
 * Offline Supabase shim for the video-producer product bundle. Product client
 * modules construct CRUD handles at import time, but film previews render from
 * local fixtures and never talk to Supabase.
 */
export const AvaSupabase = {
  /** Returns a cached offline Supabase client without session timers. */
  db: (): AvaSupabaseDBClient => {
    cachedClient ??= createClient(
      OFFLINE_SUPABASE_URL,
      "offline-video-producer-anon-key",
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      },
    );
    return cachedClient;
  },
  /** Returns the placeholder local Supabase REST base URL. */
  getAPIURL: (): string => {
    return OFFLINE_SUPABASE_URL;
  },
  /** Returns the placeholder local Supabase Edge Functions base URL. */
  getEdgeFunctionsURL: (): string => {
    return `${OFFLINE_SUPABASE_URL}/functions/v1`;
  },
};
