import { createClient } from "@supabase/supabase-js";
import type { Database } from "$/types/database.types.ts";

/** A request the client under test put on the wire. */
export type SentRequest = { method: string; target: string; body: unknown };

/** What the stand-in server answers to one `METHOD target` request. */
export type CannedResponse = {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
};

/**
 * Builds a real Supabase client whose network is replaced by canned answers, so
 * the query builder decides when a request is sent, as it does in production.
 * A target is a table name for the data API and a path for anything else.
 */
export function createRecordingSupabaseClient(
  responses: Readonly<Record<string, CannedResponse>>,
) {
  const sent: SentRequest[] = [];
  const client = createClient<Database>(
    "http://supabase.invalid",
    "test-key",
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input, init) => {
          const method = init?.method ?? "GET";
          const target = new URL(String(input)).pathname.replace(
            "/rest/v1/",
            "",
          );
          sent.push({
            method,
            target,
            body: init?.body ? JSON.parse(String(init.body)) : undefined,
          });
          const canned = responses[`${method} ${target}`] ?? {
            status: 400,
            body: { message: `Unexpected request: ${method} ${target}` },
          };
          return new Response(
            method === "HEAD" ? null : JSON.stringify(canned.body ?? null),
            {
              status: canned.status ?? 200,
              headers: {
                "Content-Type": "application/json",
                ...canned.headers,
              },
            },
          );
        },
      },
    },
  );
  return { client, sent };
}

/** The requests that save or change something. */
export function getSentWrites(sent: readonly SentRequest[]): SentRequest[] {
  return sent.filter((request) => {
    return request.method !== "GET" && request.method !== "HEAD";
  });
}
