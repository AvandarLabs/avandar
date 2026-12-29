import { useEffect, useSyncExternalStore } from "react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobKeys } from "@/clients/jobs/BackgroundJobClient/BackgroundJobKeys";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { JobProgressIndicator } from "./JobProgressIndicator";
import css from "./JobProgressPanel.module.css";
import type {
  JobScope,
  JobSessionSnapshot,
} from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  BackgroundJobFeedback,
  JobEntry,
  JobId,
} from "@/lib/utils/state/JobProgressStore/JobProgressStore";

type ListedJob = Readonly<{ id: JobId; entry: JobEntry }>;

function _isSameScope(options: {
  first: Readonly<JobScope>;
  second: Readonly<JobScope>;
}): boolean {
  const { first, second } = options;
  if (
    first.platform !== second.platform ||
    first.userId !== second.userId ||
    first.generation !== second.generation
  ) {
    return false;
  }
  if (first.platform === "desktop" && second.platform === "desktop") {
    return first.mainGeneration === second.mainGeneration;
  }
  return true;
}

function _isNavigatorOffline(): boolean {
  const nav = (globalThis as { navigator?: { onLine?: boolean } }).navigator;
  return nav?.onLine === false;
}

function _getPauseFeedback(
  existingFeedback: BackgroundJobFeedback | undefined,
): BackgroundJobFeedback {
  if (_isNavigatorOffline() || existingFeedback === "offline") {
    return "offline";
  }
  return "refresh";
}

function _gatePausedEntry(entry: JobEntry): JobEntry {
  if (
    entry.background === undefined ||
    entry.status === "done" ||
    entry.status === "error"
  ) {
    return entry;
  }
  const pausedBackground = {
    ...entry.background,
    feedback: _getPauseFeedback(entry.background.feedback),
  };
  if (entry.status === "determinate") {
    return {
      status: "determinate",
      label: entry.label,
      current: entry.current,
      total: entry.total,
      detail: entry.detail,
      background: pausedBackground,
    };
  }
  return {
    status: "indeterminate",
    label: entry.label,
    detail: entry.detail,
    background: pausedBackground,
  };
}

function _selectVisibleJobs(options: {
  jobs: readonly ListedJob[];
  sessionSnapshot: JobSessionSnapshot;
}): ListedJob[] {
  const { jobs, sessionSnapshot } = options;
  const activeScope = sessionSnapshot.scope;
  const isTransitioning = JobSession.isTransitioning();

  return jobs.flatMap((item): ListedJob[] => {
    const { entry } = item;
    if (entry.background === undefined) {
      return [item];
    }
    if (
      activeScope === undefined ||
      !_isSameScope({ first: entry.background.scope, second: activeScope })
    ) {
      return [];
    }
    if (sessionSnapshot.state === "ready" && !isTransitioning) {
      return [item];
    }
    if (sessionSnapshot.state === "suspended") {
      return [{ id: item.id, entry: _gatePausedEntry(entry) }];
    }
    return [];
  });
}

function _clearMismatchedScopedJobs(options: {
  jobs: readonly ListedJob[];
  sessionSnapshot: JobSessionSnapshot;
}): void {
  const { jobs, sessionSnapshot } = options;
  const activeScope = sessionSnapshot.scope;
  const mismatchedScopesByKey = new Map<string, JobScope>();
  const mismatchedIds: JobId[] = [];

  jobs.forEach(({ id, entry }) => {
    if (entry.background === undefined) {
      return;
    }
    const matchesOwner =
      activeScope !== undefined &&
      _isSameScope({ first: entry.background.scope, second: activeScope });
    if (!matchesOwner) {
      const scopeKey = JSON.stringify(
        BackgroundJobKeys.scope(entry.background.scope),
      );
      if (!mismatchedScopesByKey.has(scopeKey)) {
        mismatchedScopesByKey.set(scopeKey, entry.background.scope);
      }
      mismatchedIds.push(id);
    }
  });

  Array.from(mismatchedScopesByKey.values()).forEach((scope) => {
    WatchedBackgroundJobsStore.clearScope(scope);
  });
  mismatchedIds.forEach((id) => {
    if (JobProgressStore.getJob(id) !== undefined) {
      JobProgressStore.finishJob(id);
    }
  });
}

/**
 * Floating panel holding one {@link JobProgressIndicator} per visible job live
 * in {@link JobProgressStore}. Gates server background job entries
 * synchronously against the live `JobSession` snapshot, keeps same-owner
 * confirmed data with pause feedback and no active actions when suspended, and
 * clears mismatched-scope entries on session or account changes.
 */
export function JobProgressPanel(): JSX.Element | null {
  useSyncExternalStore(
    JobProgressStore.subscribe,
    JobProgressStore.getVersion,
    JobProgressStore.getVersion,
  );
  const sessionSnapshot = useSyncExternalStore(
    JobSession.subscribe,
    JobSession.getSnapshot,
    JobSession.getSnapshot,
  );

  const jobs = JobProgressStore.getAllJobs();
  const visibleJobs = _selectVisibleJobs({ jobs, sessionSnapshot });

  useEffect(() => {
    return WatchedBackgroundJobsStore.observeProgressStore();
  }, []);

  useEffect(() => {
    _clearMismatchedScopedJobs({ jobs, sessionSnapshot });
  }, [jobs, sessionSnapshot]);

  if (visibleJobs.length === 0) {
    return null;
  }

  return (
    <div className={css.jobProgressPanel}>
      {visibleJobs.map(({ id, entry }) => {
        return <JobProgressIndicator key={id} id={id} entry={entry} />;
      })}
    </div>
  );
}
