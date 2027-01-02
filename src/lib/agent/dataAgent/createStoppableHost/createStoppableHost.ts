import { runUntilAborted } from "@/lib/utils/runUntilAborted";
import type { DataAgentHost } from "@/lib/agent/dataAgent/DataAgentHost";

function _wrapSqlQuery<Result>({
  query,
  signal,
}: {
  query: (sql: string, signal: AbortSignal) => Promise<Result>;
  signal: AbortSignal;
}): (sql: string) => Promise<Result> {
  return (sql) => {
    return runUntilAborted({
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
  const {
    addDashboardBlock,
    approveColumnLabels,
    checkQuery,
    readColumnDetails,
  } = host;
  const wrapRequest = <Request extends { signal?: AbortSignal }, Result>(
    operation: (request: Request) => Promise<Result>,
  ) => {
    return (request: Request): Promise<Result> => {
      return runUntilAborted({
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
    readColumnDetails: readColumnDetails && wrapRequest(readColumnDetails),
    approveColumnLabels:
      approveColumnLabels && wrapRequest(approveColumnLabels),
  };
}
