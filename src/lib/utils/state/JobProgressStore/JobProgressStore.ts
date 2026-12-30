import { uuid } from "$/lib/uuid";
import { createExternalStore } from "@/lib/utils/state/createExternalStore";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { BackgroundJobProgressCopy } from "@/lib/jobs/makeProgressCopyFromBackgroundJob/makeProgressCopyFromBackgroundJob";
import type { UUID } from "@avandar/utils";

/** Identifies one live entry in {@link JobProgressStore}. */
export type JobId = UUID<"Job">;

/** Inline feedback kinds shown on a background job progress indicator. */
export type BackgroundJobFeedback =
  /** The device is offline, so progress cannot be read. */
  | "offline"
  /** The latest progress read failed while online. */
  | "refresh"
  /** The server refused the cancel request for lack of permission. */
  | "refused"
  /** The cancel request failed for a network or transient reason. */
  | "cancelFailed";

/**
 * Structured metadata attached to a {@link JobEntry} backed by a server
 * background job so the panel can translate copy reactively and bind inline
 * feedback to the owning session scope.
 */
export type BackgroundJobEntryMeta = {
  scope: JobScope;
  jobId: BackgroundJob.Id;
  copy: BackgroundJobProgressCopy;
  feedback?: BackgroundJobFeedback;
};

/** The progress state of one job tracked by {@link JobProgressStore}. */
export type JobEntry =
  | {
      status: "indeterminate";
      label: string;
      detail?: string;
      onCancel?: () => void;
      background?: BackgroundJobEntryMeta;
    }
  | {
      status: "determinate";
      label: string;
      current: number;
      total: number;
      detail?: string;
      onCancel?: () => void;
      background?: BackgroundJobEntryMeta;
    }
  | {
      status: "done";
      label: string;
      message: string;
      background?: BackgroundJobEntryMeta;
    }
  | {
      status: "error";
      label: string;
      message: string;
      background?: BackgroundJobEntryMeta;
    };

type JobStoreContext = {
  jobs: Map<JobId, JobEntry>;
  bumpVersion: () => void;
};

function _transitionToTerminal(
  options: Readonly<{
    context: JobStoreContext;
    jobId: JobId;
    status: "done" | "error";
    message: string;
  }>,
): void {
  const { context, jobId, status, message } = options;
  const existingEntry = context.jobs.get(jobId);
  if (!existingEntry || existingEntry.background !== undefined) {
    return;
  }
  context.bumpVersion();
  context.jobs.set(jobId, {
    status,
    label: existingEntry.label,
    message,
  });
}

function _putBackgroundJob(
  options: Readonly<{
    context: JobStoreContext;
    id: JobId | undefined;
    entry: JobEntry;
  }>,
): JobId {
  const { context, id, entry } = options;
  if (id === undefined) {
    const localId = uuid<"Job">();
    context.bumpVersion();
    context.jobs.set(localId, entry);
    return localId;
  }
  if (!context.jobs.has(id)) {
    return id;
  }
  context.bumpVersion();
  context.jobs.set(id, entry);
  return id;
}

function _createJobUpdaters(context: JobStoreContext) {
  const { jobs, bumpVersion } = context;
  return {
    /** Registers a new job in the indeterminate state and returns its id. */
    startJob: (label: string, options?: { detail?: string }): JobId => {
      const jobId = uuid<"Job">();
      bumpVersion();
      jobs.set(jobId, {
        status: "indeterminate",
        label,
        detail: options?.detail,
      });
      return jobId;
    },

    /**
     * Replaces a job's entry wholesale, e.g. to switch it from
     * indeterminate to determinate. No-ops if the job already finished.
     */
    updateJob: (jobId: JobId, entry: JobEntry): void => {
      const existing = jobs.get(jobId);
      if (
        !existing ||
        (existing.background !== undefined && entry.background === undefined)
      ) {
        return;
      }
      bumpVersion();
      jobs.set(jobId, entry);
    },

    /**
     * Removes a job. Called on success, and by the user dismissing a
     * completed or failed indicator.
     */
    finishJob: (jobId: JobId): void => {
      bumpVersion();
      jobs.delete(jobId);
    },

    /**
     * Moves a job to the done state, keeping its last known label and removing
     * active actions. No-ops if the job already finished.
     */
    completeJob: (jobId: JobId, message: string): void => {
      _transitionToTerminal({ context, jobId, status: "done", message });
    },

    /**
     * Moves a job to the error state, keeping its last known label and
     * removing active actions. No-ops if the job already finished.
     */
    failJob: (jobId: JobId, message: string): void => {
      _transitionToTerminal({ context, jobId, status: "error", message });
    },

    /**
     * Atomically inserts a new background job entry when `id` is undefined, or
     * replaces an existing entry when `id` is live. Never recreates a missing
     * or dismissed supplied `id`.
     */
    putBackgroundJob: (id: JobId | undefined, entry: JobEntry): JobId => {
      return _putBackgroundJob({ context, id, entry });
    },
  };
}

/**
 * Shared store for every long-running background job that reports progress
 * to the floating job-progress indicator: offline-model downloads, dataset
 * uploads, concept record syncs, and server background jobs. Keyed by an
 * opaque local job id so any number of jobs can be in flight at once.
 */
export const JobProgressStore = createExternalStore({
  initialState: new Map<JobId, JobEntry>(),
  builder: (jobs: Map<JobId, JobEntry>) => {
    // `jobs` is mutated in place, so it cannot serve as the snapshot React's
    // `useSyncExternalStore` compares: an unchanged identity means no
    // re-render. Every updater bumps this version instead.
    let version = 0;
    const bumpVersion = (): void => {
      version += 1;
    };
    return {
      getters: {
        /**
         * A number that changes on every update. Use it as the
         * `useSyncExternalStore` snapshot, then read jobs with the getters.
         */
        getVersion: (): number => {
          return version;
        },

        /** The current entry for one job, or undefined if it isn't live. */
        getJob: (jobId: JobId): JobEntry | undefined => {
          return jobs.get(jobId);
        },

        /** Every live job, for rendering the floating indicator. */
        getAllJobs: (): Array<{ id: JobId; entry: JobEntry }> => {
          return [...jobs.entries()].map(([id, entry]) => {
            return { id, entry };
          });
        },
      },
      updaters: _createJobUpdaters({ jobs, bumpVersion }),
    };
  },
});
