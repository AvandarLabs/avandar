import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { getQueryScopeErrorIfObsolete } from "@/clients/qetl/QueryMediator/queryScopeGuards";
import type { QueryScopeGuardOptions } from "@/clients/qetl/QueryMediator/queryScopeGuards";

/** Inputs for linking final DuckDB SQL cancellation to scope revocations. */
export type ScopeLinkedSignalOptions = QueryScopeGuardOptions &
  Readonly<{ signal?: AbortSignal }>;

function _linkCallerAbortSignal(
  options: Readonly<{
    callerSignal: AbortSignal | undefined;
    controller: AbortController;
  }>,
): () => void {
  const { callerSignal, controller } = options;
  if (callerSignal === undefined) {
    return () => {};
  }
  const onCallerAbort = () => {
    if (!controller.signal.aborted) {
      controller.abort(callerSignal.reason);
    }
  };
  if (callerSignal.aborted) {
    onCallerAbort();
    return () => {};
  }
  callerSignal.addEventListener("abort", onCallerAbort, { once: true });
  return () => {
    callerSignal.removeEventListener("abort", onCallerAbort);
  };
}

/**
 * Creates an `AbortSignal` that aborts immediately when either the caller's
 * signal fires or `LocationReadScope` invalidates the query's scope.
 */
export function createScopeLinkedQuerySignal(
  options: ScopeLinkedSignalOptions,
): { signal: AbortSignal | undefined; cleanup: () => void } {
  const {
    signal: callerSignal,
    workspaceAuthorization,
    ticketsByDatasetId,
    nestedReads,
  } = options;
  if (
    workspaceAuthorization === undefined &&
    ticketsByDatasetId === undefined
  ) {
    return {
      signal: callerSignal,
      cleanup: () => {},
    };
  }
  const controller = new AbortController();
  const detachCallerSignal = _linkCallerAbortSignal({
    callerSignal,
    controller,
  });
  const abortIfObsolete = () => {
    const scopeError = getQueryScopeErrorIfObsolete({
      workspaceAuthorization,
      ticketsByDatasetId,
      nestedReads,
    });
    if (scopeError !== undefined && !controller.signal.aborted) {
      controller.abort(scopeError);
    }
  };
  const unsubscribeScope = LocationReadScope.subscribe(abortIfObsolete);
  abortIfObsolete();
  return {
    signal: controller.signal,
    cleanup: () => {
      unsubscribeScope();
      detachCallerSignal();
    },
  };
}
