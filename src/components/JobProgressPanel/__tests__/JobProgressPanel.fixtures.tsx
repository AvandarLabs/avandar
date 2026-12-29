/** Shared test helpers and scope fixtures for `JobProgressPanel` unit tests. */
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { render } from "@/test-utils";
import { JobProgressPanel } from "../JobProgressPanel";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  BackgroundJobFeedback,
  JobId,
} from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import type { I18n } from "@lingui/core";

/** Primary remote background job UUID fixture for panel tests. */
export const REMOTE_JOB_ID =
  "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id;

/** Secondary remote background job UUID fixture for multi-job panel tests. */
export const OTHER_REMOTE_JOB_ID =
  "44444444-4444-4444-8444-444444444444" as BackgroundJob.Id;

/** Primary signed-in user UUID fixture for panel tests. */
export const TEST_USER_A = "11111111-1111-4111-8111-111111111111";

/** Alternate signed-in user UUID fixture for account-change panel tests. */
export const TEST_USER_B = "22222222-2222-4222-8222-222222222222";

/** Default web session scope fixture for `TEST_USER_A` in panel tests. */
export const TEST_SCOPE: JobScope = {
  platform: "web",
  userId: TEST_USER_A,
  generation: 1,
};

/** Renders `JobProgressPanel` inside `I18nProvider` for panel test suites. */
export function renderJobProgressPanel(i18nInstance: I18n = i18n): void {
  render(
    <I18nProvider i18n={i18nInstance}>
      <JobProgressPanel />
    </I18nProvider>,
  );
}

/** Configures and verifies a ready web `JobSession` for `userId` in tests. */
export async function activateWebJobSession(
  userId: string = TEST_USER_A,
): Promise<JobScope> {
  const now = 10_000;
  JobSession.__configureForTests({
    now: () => {
      return now;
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
      return { kind: "session", userId, expiresAt: now + 60_000 };
    },
    refreshWebSession: async () => {
      return { kind: "session", userId, expiresAt: now + 60_000 };
    },
  });
  JobSession.observe("SIGNED_IN", userId);
  await JobSession.recheck();
  return JobSession.getSnapshot().scope!;
}

/** Configures and verifies a ready desktop `JobSession` in panel tests. */
export async function activateDesktopJobSession(options: {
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

type RunningEntryFixtureOptions = {
  scope: JobScope;
  jobId?: BackgroundJob.Id;
  current?: number;
  total?: number;
  onCancel?: () => void;
  feedback?: BackgroundJobFeedback;
};

/** Inserts a determinate running background entry into `JobProgressStore`. */
export function putRunningBackgroundEntry(
  options: RunningEntryFixtureOptions,
): JobId {
  const {
    scope,
    jobId = REMOTE_JOB_ID,
    current = 2,
    total = 4,
    onCancel,
    feedback,
  } = options;
  return JobProgressStore.putBackgroundJob(undefined, {
    status: "determinate",
    label: "stale-label",
    current,
    total,
    ...(onCancel === undefined ? {} : { onCancel }),
    background: {
      scope,
      jobId,
      copy: {
        jobType: "geocode_dataset",
        phase: { kind: "running", current, total },
      },
      ...(feedback === undefined ? {} : { feedback }),
    },
  });
}

/** Inserts a finished background entry into `JobProgressStore` for tests. */
export function putDoneBackgroundEntry(options: {
  scope: JobScope;
  jobId?: BackgroundJob.Id;
}): JobId {
  const { scope, jobId = OTHER_REMOTE_JOB_ID } = options;
  return JobProgressStore.putBackgroundJob(undefined, {
    status: "done",
    label: "Stale English Title",
    message: "Stale English Body",
    background: {
      scope,
      jobId,
      copy: { jobType: "geocode_dataset", phase: { kind: "finished" } },
    },
  });
}
