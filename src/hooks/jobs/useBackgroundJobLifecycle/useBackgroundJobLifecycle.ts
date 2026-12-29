import { useEffect } from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobClient } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { WatchedBackgroundJobsStoreScopeHelpers } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStoreScopeHelpers";
import type {
  JobScope,
  JobSessionSnapshot,
} from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { QueryClient } from "@tanstack/react-query";

type LifecycleRuntime = {
  mounts: Set<symbol>;
  trackedScope: JobScope | undefined;
  unsubscribeSession: (() => void) | undefined;
  unsubscribeProgress: (() => void) | undefined;
  teardownScheduled: boolean;
};

const runtimesByClient = new WeakMap<QueryClient, LifecycleRuntime>();

function _getRuntime(queryClient: QueryClient): LifecycleRuntime {
  const existing = runtimesByClient.get(queryClient);
  if (existing !== undefined) {
    return existing;
  }
  const created: LifecycleRuntime = {
    mounts: new Set<symbol>(),
    trackedScope: undefined,
    unsubscribeSession: undefined,
    unsubscribeProgress: undefined,
    teardownScheduled: false,
  };
  runtimesByClient.set(queryClient, created);
  return created;
}

function _getAllowedScope(options: {
  snapshot: JobSessionSnapshot;
  isTransitioning: boolean;
}): JobScope | undefined {
  const { snapshot, isTransitioning } = options;
  if (
    isTransitioning ||
    snapshot.scope === undefined ||
    (snapshot.state !== "ready" && snapshot.state !== "suspended")
  ) {
    return undefined;
  }
  return BackgroundJobKeys.scope(snapshot.scope)[1];
}

function _isJobScopeCandidate(value: unknown): value is JobScope {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  if (
    typeof record.userId !== "string" ||
    typeof record.generation !== "number"
  ) {
    return false;
  }
  if (record.platform === "web") {
    return true;
  }
  return (
    record.platform === "desktop" && typeof record.mainGeneration === "number"
  );
}

function _collectKnownScopes(queryClient: QueryClient): JobScope[] {
  const scopesByKey = new Map<string, JobScope>();
  const addScope = (scope: Readonly<JobScope>): void => {
    const key = WatchedBackgroundJobsStoreScopeHelpers.makeScopeKey(scope);
    if (!scopesByKey.has(key)) {
      scopesByKey.set(key, BackgroundJobKeys.scope(scope)[1]);
    }
  };
  JobProgressStore.getAllJobs().forEach(({ entry }) => {
    if (entry.background !== undefined) {
      addScope(entry.background.scope);
    }
  });
  const clientName = BackgroundJobClient.getClientName();
  queryClient
    .getQueryCache()
    .findAll({ queryKey: [clientName] })
    .forEach((query) => {
      const candidate = query.queryKey[1];
      if (_isJobScopeCandidate(candidate)) {
        addScope(candidate);
      }
    });
  queryClient
    .getMutationCache()
    .findAll({ mutationKey: [clientName] })
    .forEach((mutation) => {
      const candidate = mutation.options.mutationKey?.[1];
      if (_isJobScopeCandidate(candidate)) {
        addScope(candidate);
      }
    });
  return Array.from(scopesByKey.values());
}

function _stripScopeActions(scope: Readonly<JobScope>): void {
  JobProgressStore.getAllJobs().forEach(({ id, entry }) => {
    if (
      entry.background === undefined ||
      entry.status === "done" ||
      entry.status === "error" ||
      entry.onCancel === undefined ||
      !WatchedBackgroundJobsStoreScopeHelpers.isSameScope({
        first: entry.background.scope,
        second: scope,
      })
    ) {
      return;
    }
    if (entry.status === "determinate") {
      JobProgressStore.putBackgroundJob(id, {
        status: "determinate",
        label: entry.label,
        current: entry.current,
        total: entry.total,
        detail: entry.detail,
        background: entry.background,
      });
      return;
    }
    JobProgressStore.putBackgroundJob(id, {
      status: "indeterminate",
      label: entry.label,
      detail: entry.detail,
      background: entry.background,
    });
  });
}

function _retireScope(options: {
  queryClient: QueryClient;
  scope: Readonly<JobScope>;
}): void {
  const { queryClient, scope } = options;
  WatchedBackgroundJobsStore.clearScope(scope);
  const scopeKey = BackgroundJobKeys.scope(scope);
  void queryClient.cancelQueries({ queryKey: scopeKey });
  queryClient.removeQueries({ queryKey: scopeKey });
  const mutationCache = queryClient.getMutationCache();
  mutationCache.findAll({ mutationKey: scopeKey }).forEach((mutation) => {
    mutationCache.remove(mutation);
  });
}

function _retireMismatchedScopes(options: {
  queryClient: QueryClient;
  allowedScope: JobScope | undefined;
}): void {
  const { queryClient, allowedScope } = options;
  _collectKnownScopes(queryClient).forEach((scope) => {
    const matches =
      allowedScope !== undefined &&
      WatchedBackgroundJobsStoreScopeHelpers.isSameScope({
        first: scope,
        second: allowedScope,
      });
    if (!matches) {
      _retireScope({ queryClient, scope });
    }
  });
}

function _suspendScope(options: {
  queryClient: QueryClient;
  scope: Readonly<JobScope>;
}): void {
  const { queryClient, scope } = options;
  void queryClient.cancelQueries({ queryKey: BackgroundJobKeys.scope(scope) });
  _stripScopeActions(scope);
}

function _onSessionChange(options: {
  queryClient: QueryClient;
  runtime: LifecycleRuntime;
}): void {
  const { queryClient, runtime } = options;
  const snapshot = JobSession.getSnapshot();
  const isTransitioning = JobSession.isTransitioning();
  const allowedScope = _getAllowedScope({ snapshot, isTransitioning });
  const priorScope = runtime.trackedScope;
  if (
    priorScope !== undefined &&
    (allowedScope === undefined ||
      !WatchedBackgroundJobsStoreScopeHelpers.isSameScope({
        first: priorScope,
        second: allowedScope,
      }))
  ) {
    _retireScope({ queryClient, scope: priorScope });
  }
  _retireMismatchedScopes({ queryClient, allowedScope });
  if (
    allowedScope !== undefined &&
    snapshot.state === "suspended" &&
    !isTransitioning
  ) {
    _suspendScope({ queryClient, scope: allowedScope });
  }
  runtime.trackedScope = allowedScope;
}

function _teardownAllOwnedState(options: {
  queryClient: QueryClient;
  runtime: LifecycleRuntime;
}): void {
  const { queryClient, runtime } = options;
  if (runtime.trackedScope !== undefined) {
    _retireScope({ queryClient, scope: runtime.trackedScope });
  }
  const currentScope = JobSession.getSnapshot().scope;
  if (currentScope !== undefined) {
    _retireScope({ queryClient, scope: currentScope });
  }
  _retireMismatchedScopes({ queryClient, allowedScope: undefined });
  runtime.trackedScope = undefined;
}

function _installListeners(options: {
  queryClient: QueryClient;
  runtime: LifecycleRuntime;
}): void {
  const { queryClient, runtime } = options;
  const snapshot = JobSession.getSnapshot();
  const isTransitioning = JobSession.isTransitioning();
  const allowedScope = _getAllowedScope({ snapshot, isTransitioning });
  runtime.trackedScope = allowedScope;
  _retireMismatchedScopes({ queryClient, allowedScope });
  if (
    allowedScope !== undefined &&
    snapshot.state === "suspended" &&
    !isTransitioning
  ) {
    _suspendScope({ queryClient, scope: allowedScope });
  }
  runtime.unsubscribeSession = JobSession.subscribe(() => {
    _onSessionChange({ queryClient, runtime });
  });
  runtime.unsubscribeProgress =
    WatchedBackgroundJobsStore.observeProgressStore();
}

function _attachLifecycle(queryClient: QueryClient): () => void {
  const runtime = _getRuntime(queryClient);
  const token = Symbol("bgJobLifecycle");
  runtime.mounts.add(token);
  if (runtime.unsubscribeSession === undefined) {
    _installListeners({ queryClient, runtime });
  }
  return () => {
    if (!runtime.mounts.delete(token) || runtime.mounts.size > 0) {
      return;
    }
    runtime.unsubscribeSession?.();
    runtime.unsubscribeSession = undefined;
    runtime.unsubscribeProgress?.();
    runtime.unsubscribeProgress = undefined;
    if (runtime.teardownScheduled) {
      return;
    }
    runtime.teardownScheduled = true;
    queueMicrotask(() => {
      runtime.teardownScheduled = false;
      if (runtime.mounts.size === 0) {
        _teardownAllOwnedState({ queryClient, runtime });
      }
    });
  };
}

/**
 * Installs a single root `JobSession` and `JobProgressStore` lifecycle
 * subscriber on `queryClient` that synchronously retires leases, panel entries,
 * scoped queries, and scoped mutations on scope retirement, suspends pending
 * reads and actions when suspended, and tears down owned state on root unmount.
 *
 * Called once in the application root (`MainWrapper`) before `useAuth` starts
 * initial session lookup so cleanup runs even when no app shell is mounted.
 */
export function useBackgroundJobLifecycle(queryClient: QueryClient): void {
  useEffect(() => {
    return _attachLifecycle(queryClient);
  }, [queryClient]);
}
