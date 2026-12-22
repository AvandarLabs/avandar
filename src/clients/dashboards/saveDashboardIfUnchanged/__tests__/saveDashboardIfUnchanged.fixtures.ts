import { createClient } from "@supabase/supabase-js";
import { vi } from "vitest";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Database } from "$/types/database.types";
import type { SqliteTransport } from "@avandar/clients";

/** Complete persisted row for conditional-save transport regressions. */
export function makeConditionalSaveRow(): Dashboard.T<"DBRead"> {
  return {
    id: "22222222-2222-4222-8222-222222222222",
    workspace_id: "11111111-1111-4111-8111-111111111111",
    owner_id: "33333333-3333-4333-8333-333333333333",
    owner_profile_id: "44444444-4444-4444-8444-444444444444",
    name: "Initial",
    config: { root: { props: { title: "Initial" } }, content: [] },
    description: null,
    slug: null,
    visibility: "draft",
    is_public: false,
    is_restricted: false,
    created_at: "2026-12-21T00:00:00.000001Z",
    updated_at: "2026-12-21T00:00:00.000001Z",
    snapshot_revision: null,
    snapshot_transition_kind: null,
    snapshot_transition_prior_revision: null,
    snapshot_transition_prior_visibility: null,
    snapshot_transition_revision: null,
    snapshot_transition_target_visibility: null,
  };
}

/**
 * Persisted-row oracle below the real PostgREST builder and SQLite SQL emitter.
 * Only transport execution is fake, so omitted predicates permit stale writes.
 */
export function makeConditionalSaveBoundary() {
  let row: Record<string, unknown> | undefined = makeConditionalSaveRow();
  let release = () => {};
  let reached = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const started = new Promise<void>((resolve) => { reached = resolve; });
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    reached();
    await gate;
    const matches = row && [...url.searchParams].every(([key, condition]) => {
      if (key === "select") { return true; }
      return condition === "is.null" ? row?.[key] === null : String(row?.[key]) === condition.slice(3);
    });
    if (!matches || !row) { return Response.json([]); }
    row = { ...row, ...JSON.parse(String(init?.body)), updated_at: "2026-12-21T00:00:00.000002Z" };
    return Response.json([row]);
  });
  const sqliteQuery = vi.fn<SqliteTransport["query"]>(async ({ sql, params }) => {
    reached();
    await gate;
    const [setSql, whereSql = ""] = sql.split(/\bwhere\b/i);
    const assignments = [...setSql!.matchAll(/"([a-z_]+)"\s*=\s*\?/g)];
    const conditions = [...whereSql.matchAll(/"([a-z_]+)"\s+(=|is)\s+\?/g)];
    const matches = row && conditions.every(([_, column, operator], index) => {
      const expected = params[assignments.length + index];
      return row?.[column!] === expected && (operator === "is" || expected !== null);
    });
    if (!matches || !row) { return { rows: [] }; }
    row = { ...row, ...Object.fromEntries(assignments.map(([, column], index) => { return [column, params[index]]; })) };
    return { rows: [{ ...row, is_public: 0, is_restricted: 0 }] };
  });
  return {
    dbClient: createClient<Database>("http://127.0.0.1:54321", "mock-supabase-test-only", {
      auth: { persistSession: false }, global: { fetch },
    }),
    fetch,
    sqliteQuery,
    started,
    release: () => { release(); },
    read: () => { return structuredClone(row); },
    replace: (replacement: Record<string, unknown> | undefined) => { row = replacement; },
  };
}
