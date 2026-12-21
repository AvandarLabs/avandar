import { createClient } from "@supabase/supabase-js";

const MAX_PAGE_SIZE = 1_000;
const VETTED_ERROR_CODE_PATTERN = /^(?:PGRST\d{3}|[0-9A-Z]{5})$/;

const KEYSET_ORDERED_TABLES: ReadonlySet<string> = new Set([
  "datasets__geocoding_bindings",
  "datasets__geocoded_addresses",
]);

type SupabaseQueryResult = PromiseLike<{
  data: Array<Record<string, unknown>> | null;
  error: { message: string; code?: string | null } | null;
}>;

type SupabaseKeysetQuery = {
  gt: (
    column: string,
    value: string,
  ) => {
    limit: (pageSize: number) => SupabaseQueryResult;
  };
  limit: (pageSize: number) => SupabaseQueryResult;
};

type SupabaseTableSelectQuery = {
  range: (from: number, to: number) => SupabaseQueryResult;
  order: (
    column: string,
    options: Readonly<{ ascending: boolean }>,
  ) => SupabaseKeysetQuery;
};

/**
 * Minimal Supabase client query surface consumed by `createSupabaseRestClient`
 * when paging table snapshots, for example a `@supabase/supabase-js` client or
 * a fake injected in tests.
 */
export type SupabaseRestQueryClient = {
  from: (table: string) => {
    select: (columns: string) => SupabaseTableSelectQuery;
  };
};

/**
 * Builds a per-request {@link SupabaseRestQueryClient} scoped to a user access
 * token, used by `createSupabaseRestClient`.
 */
export type SupabaseRestClientFactory = (
  options: Readonly<{
    url: string;
    anonKey: string;
    accessToken: string;
  }>,
) => SupabaseRestQueryClient;

/**
 * Minimal "read every row of a table" surface used by the snapshot
 * bootstrap. Lives in Bun main so the webview never sees the anon key.
 * For now, this is the only Supabase-talking code path outside the
 * webview; the sync engine will eventually reuse the same surface.
 */
export type SupabaseRestClient = {
  /**
   * Page through every row of `table` from Supabase under the user's
   * JWT (so RLS scopes the result to that user's data).
   *
   * @param table - Public-schema table name.
   * @param accessToken - User access token (passed as `Authorization:
   *   Bearer …` on every request).
   * @returns Every row in the table as Supabase JS returned it
   *   (booleans are real booleans, `jsonb` columns are already parsed
   *   JS objects).
   */
  selectAll: (
    table: string,
    accessToken: string,
  ) => Promise<ReadonlyArray<Record<string, unknown>>>;
};

type _SelectAllTableRowsOptions = {
  url: string;
  anonKey: string;
  pageSize: number;
  table: string;
  accessToken: string;
  createClientFn: SupabaseRestClientFactory;
};

function _createDefaultSupabaseClient(
  options: Readonly<{ url: string; anonKey: string; accessToken: string }>,
): SupabaseRestQueryClient {
  // Per-call client so the user's JWT lives in this request's headers without
  // polluting the Bun-main process's broader auth state. `persistSession:
  // false` because there is no browser storage to write to in Bun main.
  return createClient(options.url, options.anonKey, {
    global: {
      headers: { Authorization: `Bearer ${options.accessToken}` },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function _validateKeysetPage(
  options: Readonly<{
    table: string;
    page: ReadonlyArray<Record<string, unknown>>;
    previousLastId: string | undefined;
  }>,
): string {
  const { table, page, previousLastId } = options;
  let cursorId = previousLastId;
  page.forEach((row) => {
    const rowId = row.id;
    if (typeof rowId !== "string" || rowId.length === 0) {
      throw new Error(
        `Supabase selectAll ${table} failed: row is missing a string id`,
      );
    }
    if (cursorId !== undefined && rowId <= cursorId) {
      throw new Error(
        `Supabase selectAll ${table} failed: duplicate or non-advancing id boundary`,
      );
    }
    cursorId = rowId;
  });
  if (cursorId === undefined) {
    throw new Error(
      `Supabase selectAll ${table} failed: keyset page did not advance`,
    );
  }
  return cursorId;
}

function _buildKeysetError(
  options: Readonly<{
    table: string;
    pageIndex: number;
    code: string | null | undefined;
  }>,
): Error {
  const { table, pageIndex, code } = options;
  if (typeof code === "string" && VETTED_ERROR_CODE_PATTERN.test(code)) {
    return new Error(
      `Supabase selectAll ${table} failed (keyset page ${pageIndex}, code ${code})`,
    );
  }
  return new Error(
    `Supabase selectAll ${table} failed (keyset page ${pageIndex})`,
  );
}

async function _selectAllByKeyset(
  options: Readonly<{
    client: SupabaseRestQueryClient;
    pageSize: number;
    table: string;
  }>,
): Promise<ReadonlyArray<Record<string, unknown>>> {
  const { client, pageSize, table } = options;
  const all: Array<Record<string, unknown>> = [];
  let lastId: string | undefined;
  let pageIndex = 0;

  // Paging loop: termination depends on the server's response size, so this is
  // a non-collection cursor loop.
  for (;;) {
    const orderedQuery = client
      .from(table)
      .select("*")
      .order("id", { ascending: true });
    const { data, error } =
      lastId === undefined
        ? await orderedQuery.limit(pageSize)
        : await orderedQuery.gt("id", lastId).limit(pageSize);
    if (error) {
      throw _buildKeysetError({ table, pageIndex, code: error.code });
    }
    if (!Array.isArray(data)) {
      throw new Error(
        `Supabase selectAll ${table} failed (keyset page ${pageIndex}): expected array response`,
      );
    }
    if (data.length === 0) {
      break;
    }
    lastId = _validateKeysetPage({ table, page: data, previousLastId: lastId });
    all.push(...data);
    if (data.length < pageSize) {
      break;
    }
    pageIndex += 1;
  }
  return all;
}

async function _selectAllByRange(
  options: Readonly<{
    client: SupabaseRestQueryClient;
    pageSize: number;
    table: string;
  }>,
): Promise<ReadonlyArray<Record<string, unknown>>> {
  const { client, pageSize, table } = options;
  const all: Array<Record<string, unknown>> = [];
  let from = 0;
  // Paging loop: termination depends on the server's response size, so this is
  // a non-collection cursor loop.
  for (;;) {
    const to = from + pageSize - 1;
    const { data, error } = await client
      // The synced tables are listed in `SYNCABLE_TABLES` as plain strings,
      // not literal types in the registered Supabase database schema.
      .from(table)
      .select("*")
      .range(from, to);
    if (error) {
      throw new Error(
        `Supabase selectAll ${table} failed (range ${from}-${to}): ${error.message}`,
      );
    }
    const page = data ?? [];
    all.push(...page);
    if (page.length < pageSize) {
      break;
    }
    from += pageSize;
  }
  return all;
}

async function _selectAllTableRows(
  options: Readonly<_SelectAllTableRowsOptions>,
): Promise<ReadonlyArray<Record<string, unknown>>> {
  const { url, anonKey, pageSize, table, accessToken, createClientFn } =
    options;
  const client = createClientFn({ url, anonKey, accessToken });
  if (KEYSET_ORDERED_TABLES.has(table)) {
    return _selectAllByKeyset({ client, pageSize, table });
  }
  return _selectAllByRange({ client, pageSize, table });
}

/**
 * Build a {@link SupabaseRestClient} backed by `@supabase/supabase-js`
 * (the same library the web bundle uses). Reads
 * `VITE_SUPABASE_API_URL` / `VITE_SUPABASE_ANON_KEY` by default; tests
 * may inject a fake {@link SupabaseRestClient} or `createClientFn`.
 */
export function createSupabaseRestClient(
  overrides: Readonly<{
    url?: string;
    anonKey?: string;
    pageSize?: number;
    createClientFn?: SupabaseRestClientFactory;
  }> = {},
): SupabaseRestClient {
  const url = overrides.url ?? process.env.VITE_SUPABASE_API_URL ?? "";
  const anonKey = overrides.anonKey ?? process.env.VITE_SUPABASE_ANON_KEY ?? "";
  const pageSize = overrides.pageSize ?? MAX_PAGE_SIZE;
  const createClientFn =
    overrides.createClientFn ?? _createDefaultSupabaseClient;

  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > MAX_PAGE_SIZE) {
    throw new Error(
      `pageSize must be an integer between 1 and ${MAX_PAGE_SIZE}`,
    );
  }
  if (!url || !anonKey) {
    throw new Error(
      "VITE_SUPABASE_API_URL and VITE_SUPABASE_ANON_KEY must be set for the desktop snapshot bootstrap",
    );
  }

  return {
    selectAll: (table, accessToken) => {
      return _selectAllTableRows({
        url,
        anonKey,
        pageSize,
        table,
        accessToken,
        createClientFn,
      });
    },
  };
}
