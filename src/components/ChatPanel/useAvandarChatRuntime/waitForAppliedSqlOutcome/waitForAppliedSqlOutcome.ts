import { match } from "ts-pattern";
import { isWorkspaceRawSqlDataQueryKey } from "@/views/DataExplorerApp/useDataQuery/isWorkspaceRawSqlDataQueryKey";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { Query, QueryCache } from "@tanstack/react-query";

/**
 * How the Data Explorer query for SQL the chat applied ended.
 *
 * - `rows`: it succeeded and returned at least one row with a value in it.
 * - `empty`: it succeeded with no rows, or with rows whose every value is
 *   blank, as a `SUM` over no matching rows returns.
 * - `failed`: it errored, after any retries the query client makes.
 * - `unknown`: no outcome was observed, because nothing ran the SQL, it did
 *   not settle in time, or the user stopped the run that was waiting.
 */
export type AppliedSqlOutcome = "rows" | "empty" | "failed" | "unknown";

/**
 * How long a chat turn waits for the explorer query before it gives up and
 * reports `unknown`. Long enough for a first load of a large dataset.
 */
const DEFAULT_TIMEOUT_MS = 60_000;

/**
 * The query the Data Explorer is showing for `rawSql`: the matching query
 * with a mounted observer, so a cached run of the same statement that nothing
 * displays any more cannot answer for it.
 */
function _findDisplayedQuery(
  options: Readonly<{
    queryCache: QueryCache;
    workspaceId: string;
    rawSql: string;
  }>,
): Query | undefined {
  return options.queryCache
    .findAll({
      predicate: (query) => {
        return (
          query.getObserversCount() > 0 &&
          isWorkspaceRawSqlDataQueryKey(query.queryKey, options)
        );
      },
    })
    .at(-1);
}

/**
 * Whether every row holds only blanks. A total over a period with no data
 * comes back as one row of nulls, which is no answer to show as results.
 */
function _hasOnlyBlankValues(result: QueryResult.T): boolean {
  return (
    result.data.length > 0 &&
    result.data.every((row) => {
      return Object.values(row).every((value) => {
        return value === null || value === undefined;
      });
    })
  );
}

function _getSettledOutcome(
  query: Query | undefined,
): AppliedSqlOutcome | undefined {
  return query && query.state.fetchStatus === "idle"
    ? match(query.state.status)
        .with("pending", () => {
          return undefined;
        })
        .with("error", (): AppliedSqlOutcome => {
          return "failed";
        })
        .with("success", (): AppliedSqlOutcome => {
          // The cache types every query's data as unknown; a
          // `useDataQuery` query always holds a `QueryResult`.
          const result = query.state.data as QueryResult.T | undefined;
          return result !== undefined &&
            result.numRows > 0 &&
            !_hasOnlyBlankValues(result)
            ? "rows"
            : "empty";
        })
        .exhaustive()
    : undefined;
}

type WaitForAppliedSqlOutcomeOptions = {
  queryCache: QueryCache;
  workspaceId: string;
  rawSql: string;
  timeoutMs?: number;
  signal?: AbortSignal;
};

/**
 * Waits for the Data Explorer to finish running SQL the chat just applied and
 * reports how it ended, so the assistant only claims results that exist.
 *
 * The explorer runs the statement through `useDataQuery` once it renders the
 * new `rawSql`, so this watches the shared query cache rather than running
 * the SQL a second time.
 *
 * A result card in the chat runs its SQL through `useDataQuery` too, so a
 * mounted card running the same statement in the same workspace also
 * matches. Its outcome is equivalent: the same SQL against the same
 * workspace through the same query path.
 *
 * @param options.queryCache The cache the explorer's queries live in.
 * @param options.workspaceId The workspace the explorer runs the SQL against.
 * @param options.rawSql The exact statement handed to the explorer.
 * @param options.timeoutMs How long to wait before resolving `unknown`.
 * @param options.signal Resolves `unknown` at once when it aborts.
 * @returns The outcome. Never rejects.
 */
export async function waitForAppliedSqlOutcome(
  options: Readonly<WaitForAppliedSqlOutcomeOptions>,
): Promise<AppliedSqlOutcome> {
  const { queryCache, timeoutMs = DEFAULT_TIMEOUT_MS, signal } = options;
  return await new Promise<AppliedSqlOutcome>((resolve) => {
    const readOutcome = (): AppliedSqlOutcome | undefined => {
      return _getSettledOutcome(_findDisplayedQuery(options));
    };
    const initialOutcome =
      readOutcome() ?? (signal?.aborted ? "unknown" : undefined);
    if (initialOutcome) {
      resolve(initialOutcome);
      return;
    }

    let isSettled = false;
    const settle = (outcome: AppliedSqlOutcome): void => {
      if (isSettled) {
        return;
      }
      isSettled = true;
      unsubscribe();
      clearTimeout(timeoutId);
      signal?.removeEventListener("abort", settleUnknown);
      resolve(outcome);
    };
    const settleUnknown = (): void => {
      settle("unknown");
    };
    // No callback can run before both constants below are assigned: the
    // cache notifies, the timer fires, and the signal aborts asynchronously.
    const unsubscribe = queryCache.subscribe(() => {
      const outcome = readOutcome();
      if (outcome) {
        settle(outcome);
      }
    });
    const timeoutId = setTimeout(settleUnknown, timeoutMs);
    signal?.addEventListener("abort", settleUnknown, { once: true });
  });
}

/**
 * The result or error of the query the Data Explorer is showing for
 * `rawSql`, read after {@link waitForAppliedSqlOutcome} settles. Undefined
 * fields mean the explorer is not showing that query.
 */
export function readAppliedSqlResult(
  options: Readonly<{
    queryCache: QueryCache;
    workspaceId: string;
    rawSql: string;
  }>,
): { result?: QueryResult.T; errorMessage?: string } {
  const query = _findDisplayedQuery(options);
  const error = query?.state.error;
  return {
    result: query?.state.data as QueryResult.T | undefined,
    errorMessage: error instanceof Error ? error.message : undefined,
  };
}
