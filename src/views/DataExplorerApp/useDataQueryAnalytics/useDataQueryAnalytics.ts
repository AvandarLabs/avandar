import { matchLiteral } from "@avandar/utils";
import { useEffect, useRef } from "react";
import { AnalyticsClient } from "@/lib/analytics/AnalyticsClient";
import { QueryAnalyticsPayloads } from "@/views/DataExplorerApp/useDataQueryAnalytics/QueryAnalyticsPayloads/QueryAnalyticsPayloads";
import type {
  AnalyticsApp,
  QueryAnalyticsSurface,
} from "$/analytics/AnalyticsEvents/AnalyticsEvents.types";
import type { QueryResult } from "$/models/queries/QueryResult/QueryResult";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { UnknownRow } from "@/clients/DuckDbClient/DuckDbClient";
import type { DataQueryRunMetadata } from "@/views/DataExplorerApp/useDataQueryAnalytics/DataQueryRunMetadata.types";
import type { UseQueryResult } from "@tanstack/react-query";
import type { RefObject } from "react";

/**
 * The parts of the query observer the emitter reads.
 *
 * Narrowed to exactly these two so a caller cannot be misread as supplying the
 * run's own relations: every payload field is built from the run record
 * instead.
 */
export type QueryAnalyticsObserverState = Pick<
  UseQueryResult<QueryResult.T<UnknownRow>>,
  "status" | "fetchStatus"
>;

/**
 * The app surface each query surface reports its events under. A chat
 * result reports under the Data Explorer: it runs through the explorer's
 * query hook and opens in the explorer, and the chat has no app of its own.
 */
function _getAppFromSurface(surface: QueryAnalyticsSurface): AnalyticsApp {
  return matchLiteral(surface, {
    data_explorer: "data_explorer",
    dashboard_block: "dashboards",
    viz_config: "dashboards",
    chat_result: "data_explorer",
  } as const);
}

function _logQueryRunAnalytics(params: {
  runMetadata: DataQueryRunMetadata;
  surface: QueryAnalyticsSurface;
  workspaceId: Workspace.Id;
}): boolean {
  const { runMetadata, surface, workspaceId } = params;
  // The run's own outcome, not the observer's status. The observer can report
  // success over stale cached data while the attempt that just ran failed.
  if (runMetadata.outcome === "error") {
    void AnalyticsClient.logEvent({
      event: "query.failed",
      workspaceId,
      app: _getAppFromSurface(surface),
      payload: QueryAnalyticsPayloads.fromError({ surface, runMetadata }),
    });
    return true;
  }
  if (surface !== "data_explorer") {
    return false;
  }
  void AnalyticsClient.logEvent({
    event: "query.ran",
    workspaceId,
    app: "data_explorer",
    // Built entirely from the run's own record rather than observer data.
    payload: QueryAnalyticsPayloads.fromResult({ runMetadata }),
  });
  return true;
}

type UseDataQueryAnalyticsOptions = {
  surface: QueryAnalyticsSurface;
  /**
   * Undefined on both snapshot modes, which identify themselves by dashboard
   * and so have no workspace to attribute an event to.
   */
  workspaceId: Workspace.Id | undefined;
  runMetadataRef: RefObject<DataQueryRunMetadata | undefined>;
  queryResult: QueryAnalyticsObserverState;
};

/**
 * Records `query.ran` and `query.failed` once per settled query execution.
 *
 * A cache hit is not a run, and a failure that React Query retried is one
 * event rather than two.
 *
 * A failure is reported only when the query function recorded its run. That is
 * what keeps an error still sitting in the cache from being reported again
 * every time the component remounts.
 *
 * `query.ran` is deliberately restricted to the Data Explorer. A dashboard
 * with twelve blocks would otherwise report twelve queries per page view.
 *
 * Failures are recorded from workspace-authenticated surfaces only. Both
 * snapshot modes (`public` and `workspace_published`) identify themselves by
 * dashboard rather than workspace, so there is no workspace to attribute their
 * events to and they record nothing, even though `workspace_published` does
 * carry a session.
 */
export function useDataQueryAnalytics(
  options: Readonly<UseDataQueryAnalyticsOptions>,
): void {
  const { surface, workspaceId, runMetadataRef, queryResult } = options;
  const lastEmittedRunIdRef = useRef<number | undefined>(undefined);
  const { status, fetchStatus } = queryResult;

  useEffect(
    function emitSettledQueryAnalytics() {
      const runMetadata = runMetadataRef.current;
      // A cache hit serves data without invoking the query function, so an
      // absent record means no run happened rather than no data yet.
      if (workspaceId === undefined || runMetadata === undefined) {
        return;
      }
      // Wait for both fetchStatus and status so paused/retrying queries settle
      // into a single analytics event.
      if (fetchStatus !== "idle" || status === "pending") {
        return;
      }
      if (runMetadata.runId === lastEmittedRunIdRef.current) {
        return;
      }
      if (_logQueryRunAnalytics({ runMetadata, surface, workspaceId })) {
        lastEmittedRunIdRef.current = runMetadata.runId;
      }
    },
    [status, fetchStatus, workspaceId, surface, runMetadataRef],
  );
}
