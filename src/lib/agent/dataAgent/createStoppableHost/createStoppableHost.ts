import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

/**
 * Runs `operation`, or rejects with the signal's reason as soon as it
 * aborts. An operation already started is left to settle on its own.
 */
async function _runUntilStopped<Result>(
  options: Readonly<{
    signal: AbortSignal;
    operation: () => Promise<Result>;
  }>,
): Promise<Result> {
  const { signal, operation } = options;
  signal.throwIfAborted();
  let onAbort = (): void => {};
  const stopped = new Promise<never>((_resolve, reject) => {
    onAbort = () => {
      reject(signal.reason);
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([operation(), stopped]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

function _wrapSqlQuery<Result>({
  query,
  signal,
}: {
  query: (sql: string, signal: AbortSignal) => Promise<Result>;
  signal: AbortSignal;
}): (sql: string) => Promise<Result> {
  return (sql) => {
    return _runUntilStopped({
      signal,
      operation: () => {
        return query(sql, signal);
      },
    });
  };
}

/**
 * The host as one tool call uses it, so stopping the agent's run ends the
 * call at once. Any agent tool that waits on its host wraps it with the
 * signal Pi passes to `execute`, for example to run a query or ask for
 * consent. The host receives the signal so it can cancel local queries,
 * close consent prompts, and suppress late cards and dashboard changes.
 * After a stop, pending calls reject and new calls do not start. Without a
 * signal, the host is returned as it is.
 */
export function createStoppableHost(
  options: Readonly<{
    host: DataAgentHost;
    signal: AbortSignal | undefined;
  }>,
): DataAgentHost {
  const { host, signal } = options;
  if (!signal) {
    return host;
  }
  const { addDashboardBlock, checkQuery } = host;
  const wrapRequest = <Request extends { signal?: AbortSignal }, Result>(
    operation: (request: Request) => Promise<Result>,
  ) => {
    return (request: Request): Promise<Result> => {
      return _runUntilStopped({
        signal,
        operation: () => {
          return operation({ ...request, signal });
        },
      });
    };
  };
  return {
    ...host,
    showQuery: wrapRequest(host.showQuery.bind(host)),
    approveValuesForModel: wrapRequest(host.approveValuesForModel.bind(host)),
    askUser: wrapRequest(host.askUser.bind(host)),
    addDashboardBlock: addDashboardBlock && wrapRequest(addDashboardBlock),
    readColumnValues: _wrapSqlQuery({
      query: host.readColumnValues.bind(host),
      signal,
    }),
    checkQuery: checkQuery && _wrapSqlQuery({ query: checkQuery, signal }),
  };
}
