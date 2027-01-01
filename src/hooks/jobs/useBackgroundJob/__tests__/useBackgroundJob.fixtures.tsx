import { AvaQueryProvider } from "@avandar/query-hooks";
import { setupI18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { StrictMode } from "react";
import { vi } from "vitest";
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { JobProgressPanel } from "@/components/JobProgressPanel/JobProgressPanel";
import { useBackgroundJob } from "@/hooks/jobs/useBackgroundJob/useBackgroundJob";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act, renderHook } from "@/test-utils";
import { makeRunningRow, rowsReply } from "./useBackgroundJob.testHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type {
  BackgroundJobExecuteRequest,
  JobReply,
} from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { UseBackgroundJobResult } from "@/hooks/jobs/useBackgroundJob/useBackgroundJob";
import type { RenderHookResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

export {
  advanceTimers,
  configureWebJobTransport,
  DATASET_A_ID,
  DATASET_B_ID,
  getDatasetOutcomeKeys,
  JOB_1_ID,
  JOB_2_ID,
  makeDeferred,
  makeJobModel,
  makeJobRow,
  makeRunningRow,
  rowsReply,
  SAVED_LOCATIONS,
  settleDeferred,
  setupDatasetInvalidationTracking,
  USER_A_ID,
  USER_B_ID,
} from "./useBackgroundJob.testHelpers";
export type { DatasetOutcomeKeys } from "./useBackgroundJob.testHelpers";

const FUTURE_MS = 9_999_999_999_000;
const testI18n = setupI18n({ locale: "en", messages: { en: {} } });

/** Handler invoked for each `byId` transport call during hook tests. */
export type ByIdHandler = (options: {
  jobId: BackgroundJob.Id;
  userId: string;
  signal: AbortSignal | undefined;
}) => Promise<JobReply> | JobReply;

/** Handler invoked for each `wake` transport call during hook tests. */
export type WakeHandler = (options: {
  userId: string;
  now: number;
  signal: AbortSignal | undefined;
}) => Promise<JobReply> | JobReply;

type HarnessState = {
  userId: string | undefined;
  mainGen: number;
  ipcAvailable: boolean;
  sessionOffline: boolean;
  abortRejects: boolean;
  byIdHandler: ByIdHandler;
  wakeHandler: WakeHandler;
};

/** Isolated query client, controlled harness, and hook mounter for tests. */
export type JobTestContext = {
  queryClient: QueryClient;
  onError: ReturnType<typeof vi.fn>;
  wrapper: (props: Readonly<{ children: ReactNode }>) => ReactElement;
  harness: ReturnType<typeof _createHarness> &
    ReturnType<typeof _makeSessionControls>;
  mountJob: (
    jobId: BackgroundJob.Id | undefined,
  ) => RenderHookResult<
    UseBackgroundJobResult,
    { jobId: BackgroundJob.Id | undefined }
  >;
};

function _alwaysTrue(): boolean {
  return true;
}

function _raceWithAbort<T>(options: {
  promiseOrValue: Promise<T> | T;
  signal: AbortSignal | undefined;
}): Promise<T> {
  const { promiseOrValue, signal } = options;
  if (signal === undefined) {
    return Promise.resolve(promiseOrValue);
  }
  if (signal.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal.addEventListener("abort", onAbort, { once: true });
    Promise.resolve(promiseOrValue).then(
      (resolved) => {
        signal.removeEventListener("abort", onAbort);
        resolve(resolved);
      },
      (reason: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(reason);
      },
    );
  });
}

function _runIpcRequest(options: {
  req: Readonly<BackgroundJobExecuteRequest>;
  signal: AbortSignal | undefined;
  getById: ReturnType<typeof vi.fn<ByIdHandler>>;
  wake: ReturnType<typeof vi.fn<WakeHandler>>;
}): Promise<JobReply> | JobReply {
  const { req, signal, getById, wake } = options;
  const { userId } = req.owner;
  if (req.op.kind === "byId") {
    return getById({
      jobId: req.op.jobId as BackgroundJob.Id,
      userId,
      signal,
    });
  }
  if (req.op.kind === "wake") {
    return wake({ userId, now: Date.now(), signal });
  }
  return { kind: "failure", reason: "invalid", status: 0, data: null };
}

function _readDesktopSession(state: HarnessState) {
  if (!state.userId || !state.ipcAvailable) {
    return { kind: "signedOut" as const };
  }
  const mode = state.sessionOffline
    ? ("offline-cached" as const)
    : ("online" as const);
  const owner = { userId: state.userId, generation: state.mainGen };
  return { kind: "session" as const, owner, mode, expiresAt: FUTURE_MS };
}

function _configureSeams(options: {
  state: HarnessState;
  getById: ReturnType<typeof vi.fn<ByIdHandler>>;
  wake: ReturnType<typeof vi.fn<WakeHandler>>;
}): void {
  const { state, getById, wake } = options;
  const shared = {
    isOnline: _alwaysTrue,
    isDesktop: _alwaysTrue,
    isDesktopHost: _alwaysTrue,
    isIpcBridgeAvailable: () => {
      return state.ipcAvailable;
    },
    waitForPlatform: async () => {
      return "desktop" as const;
    },
  };
  JobSession.__configureForTests({
    ...shared,
    now: Date.now,
    eventTarget: new EventTarget(),
    callDesktopSession: async () => {
      return _readDesktopSession(state);
    },
  });
  JobTransport.__configureForTests({
    ...shared,
    desktopIpcTimeoutMs: 600_000,
    callIpcExecute: async (req, signal) => {
      const promiseOrValue = _runIpcRequest({ req, signal, getById, wake });
      return state.abortRejects
        ? await _raceWithAbort({ promiseOrValue, signal })
        : await promiseOrValue;
    },
  });
}

function _createHarness(options?: {
  initialById?: ByIdHandler;
  initialWake?: WakeHandler;
  abortRejects?: boolean;
}) {
  const state: HarnessState = {
    userId: undefined,
    mainGen: 1,
    ipcAvailable: true,
    sessionOffline: false,
    abortRejects: options?.abortRejects ?? true,
    byIdHandler:
      options?.initialById ??
      (() => {
        return rowsReply(makeRunningRow());
      }),
    wakeHandler:
      options?.initialWake ??
      (() => {
        return { kind: "accepted", status: 204, data: null };
      }),
  };
  const byIdSignals: AbortSignal[] = [];
  const wakeTimes: number[] = [];
  const getById = vi.fn<ByIdHandler>((call) => {
    if (call.signal) {
      byIdSignals.push(call.signal);
    }
    return state.byIdHandler(call);
  });
  const wake = vi.fn<WakeHandler>((call) => {
    wakeTimes.push(call.now);
    return state.wakeHandler(call);
  });
  _configureSeams({ state, getById, wake });
  return { state, getById, byIdSignals, wakeTimes };
}

function _makeSessionControls(state: HarnessState) {
  return {
    activateUser: async (params: {
      userId: string;
      mainGeneration?: number;
    }): Promise<JobScope> => {
      state.userId = params.userId;
      state.mainGen = params.mainGeneration ?? state.mainGen;
      await act(async () => {
        JobSession.observe("SIGNED_IN", params.userId);
        await JobSession.recheck();
      });
      const scope = JobSession.getSnapshot().scope;
      if (!scope) {
        throw new Error("Expected active JobSession scope");
      }
      return scope;
    },
    signOut: (): void => {
      state.userId = undefined;
      act(() => {
        JobSession.observe("SIGNED_OUT", undefined);
      });
    },
  };
}

function _createWrapper(options: {
  queryClient: QueryClient;
  onError: ReturnType<typeof vi.fn>;
  strict: boolean;
  showPanel: boolean;
}): (props: Readonly<{ children: ReactNode }>) => ReactElement {
  return ({ children }: Readonly<{ children: ReactNode }>): ReactElement => {
    const tree = (
      <MantineProvider>
        <I18nProvider i18n={testI18n}>
          <AvaQueryProvider onError={options.onError}>
            <QueryClientProvider client={options.queryClient}>
              {options.showPanel ? <JobProgressPanel /> : null}
              {children}
            </QueryClientProvider>
          </AvaQueryProvider>
        </I18nProvider>
      </MantineProvider>
    );
    return options.strict ? <StrictMode>{tree}</StrictMode> : tree;
  };
}

/** Resets every job singleton store, session, transport, and query manager. */
export function resetAllJobTestSingletons(): void {
  WatchedBackgroundJobsStore.__resetForTests();
  JobSession.__resetForTests();
  JobTransport.__resetForTests();
  JobProgressStore.getAllJobs().forEach(({ id }) => {
    JobProgressStore.finishJob(id);
  });
  focusManager.setFocused(true);
  onlineManager.setOnline(true);
}

/** Options for configuring an isolated background job test context. */
export type CreateJobTestContextOptions = Readonly<{
  initialById?: ByIdHandler;
  initialWake?: WakeHandler;
  abortRejects?: boolean;
  strict?: boolean;
  showPanel?: boolean;
}>;

/** Creates an isolated QueryClient, controlled transport, and hook mounter. */
export function createJobTestContext(
  options?: CreateJobTestContextOptions,
): JobTestContext {
  const queryClient = new QueryClient();
  const onError = vi.fn();
  const raw = _createHarness(options);
  const strict = options?.strict ?? false;
  const showPanel = options?.showPanel ?? false;
  const wrapper = _createWrapper({ queryClient, onError, strict, showPanel });
  const harness = { ...raw, ..._makeSessionControls(raw.state) };
  const mountJob = (jobId: BackgroundJob.Id | undefined) => {
    return renderHook(
      (props: { jobId: BackgroundJob.Id | undefined }) => {
        return useBackgroundJob(props.jobId);
      },
      { wrapper, initialProps: { jobId } },
    );
  };
  return { queryClient, onError, wrapper, harness, mountJob };
}
