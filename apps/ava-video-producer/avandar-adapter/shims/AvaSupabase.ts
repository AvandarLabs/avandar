import { createClient } from "@supabase/supabase-js";
import type { AvaSupabaseDBClient } from "$/types/AvaSupabaseDbClient.types.ts";

const OFFLINE_SUPABASE_URL = "http://127.0.0.1:54321";
const OFFLINE_SUPABASE_KEY = "offline-video-producer-anon-key";

let cachedClient: AvaSupabaseDBClient | undefined;

/**
 * Offline Supabase shim for the video-producer product bundle. Product client
 * modules construct CRUD handles at import time, but film previews render from
 * local fixtures and never talk to Supabase.
 */
export const AvaSupabase = {
  db: (): AvaSupabaseDBClient => {
    cachedClient ??= createClient(OFFLINE_SUPABASE_URL, OFFLINE_SUPABASE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
    return cachedClient;
  },
  getAPIURL: (): string => {
    return OFFLINE_SUPABASE_URL;
  },
  getEdgeFunctionsURL: (): string => {
    return `${OFFLINE_SUPABASE_URL}/functions/v1`;
  },
};
