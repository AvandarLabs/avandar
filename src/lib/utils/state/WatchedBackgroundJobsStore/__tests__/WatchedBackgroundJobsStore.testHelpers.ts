/** Shared session and fixture helpers for watched-job store tests. */
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";

/** Primary synthetic remote background job UUID for store tests. */
export const STORE_TEST_JOB_ID =
  "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id;

/** Secondary synthetic remote background job UUID for store tests. */
export const STORE_TEST_OTHER_JOB_ID =
  "44444444-4444-4444-8444-444444444444" as BackgroundJob.Id;

/** Static web scope fixture used when testing rejected/uninitialized paths. */
export const STORE_TEST_SCOPE_A: JobScope = {
  platform: "web",
  userId: "user-a",
  generation: 1,
};

/** Secondary static web scope fixture for negative scope assertions. */
export const STORE_TEST_SCOPE_B: JobScope = {
  platform: "web",
  userId: "user-b",
  generation: 1,
};

/** Builds a parsed `BackgroundJob.T` fixture with `STORE_TEST_JOB_ID`. */
export function makeWatchedJobFixture(
  overrides?: Readonly<Partial<BackgroundJob.T<"DBRead">>>,
): BackgroundJob.T {
  return BackgroundJobParsers.fromDBReadToModelRead(
    createBackgroundJobFixture({ id: STORE_TEST_JOB_ID, ...overrides }),
  );
}

/** Resets watched jobs, `JobSession`, and `JobProgressStore`. */
export function resetWatchedStoreTestState(): void {
  WatchedBackgroundJobsStore.__resetForTests();
  JobSession.__resetForTests();
  JobProgressStore.getAllJobs().forEach(({ id }) => {
    JobProgressStore.finishJob(id);
  });
}

/** Configures and verifies a ready web `JobSession` for `userId`. */
export async function activateStoreWebSession(
  userId: string,
): Promise<JobScope> {
  JobSession.__configureForTests({
    now: () => {
      return 10_000;
    },
    isOnline: () => {
      return true;
    },
    eventTarget: new EventTarget(),
    waitForPlatform: async () => {
      return "web";
    },
    isDesktopHost: () => {
      return false;
    },
    readWebSession: async () => {
      return { kind: "session", userId, expiresAt: 70_000 };
    },
    refreshWebSession: async () => {
      return { kind: "session", userId, expiresAt: 70_000 };
    },
  });
  JobSession.observe("SIGNED_IN", userId);
  await JobSession.recheck();
  return JobSession.getSnapshot().scope!;
}

/** Configures and verifies a ready desktop `JobSession` for tests. */
export async function activateStoreDesktopSession(options: {
  userId: string;
  mainGeneration: number;
}): Promise<JobScope> {
  const { userId, mainGeneration } = options;
  JobSession.__configureForTests({
    now: () => {
      return 10_000;
    },
    isOnline: () => {
      return true;
    },
    eventTarget: new EventTarget(),
    waitForPlatform: async () => {
      return "desktop";
    },
    isDesktopHost: () => {
      return true;
    },
    isDesktop: () => {
      return true;
    },
    isIpcBridgeAvailable: () => {
      return true;
    },
    callDesktopSession: async () => {
      return {
        kind: "session",
        owner: { userId, generation: mainGeneration },
        mode: "online",
        expiresAt: 70_000,
      };
    },
  });
  JobSession.observe("SIGNED_IN", userId);
  await JobSession.recheck();
  return JobSession.getSnapshot().scope!;
}
