/**
 * Controlled desktop and web transport harness builders for
 * `BackgroundJobsReattacher` integration tests.
 */
import { QueryClient } from "@tanstack/react-query";
import { createElement } from "react";
import { vi } from "vitest";
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { act } from "@/test-utils";
import { ShellHost } from "./BackgroundJobsReattacher.ShellHost";
import {
  buildHarnessState,
  dispatchIpcJobRequest,
  raceWithAbort,
  readDesktopSessionFromState,
} from "./BackgroundJobsReattacher.testHelpers";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { ShellTreeProps } from "./BackgroundJobsReattacher.ShellHost";
import type {
  CreateReattacherContextOptions,
  ReattacherCallCounts,
  ReattacherCallSignals,
  ReattacherHarnessState,
} from "./BackgroundJobsReattacher.testHelpers";
import type { Session } from "@supabase/supabase-js";
import type { ReactElement } from "react";

export type { ShellTreeProps } from "./BackgroundJobsReattacher.ShellHost";
export {
  advanceTimers,
  FIRST_JOB_ID,
  makeDeferred,
  makeRow,
  resetReattacherSingletons,
  SECOND_JOB_ID,
  THIRD_JOB_ID,
  USER_A_ID,
  USER_B_ID,
  VIEWER_JOB_ID,
} from "./BackgroundJobsReattacher.testHelpers";
export type {
  ByIdHandler,
  CancelHandler,
  CreateReattacherContextOptions,
  ReattacherCallCounts,
  ReattacherCallSignals,
  ReattacherHarnessState,
  UnfinishedHandler,
  WakeHandler,
} from "./BackgroundJobsReattacher.testHelpers";

const WEB_EXPIRES_MS = 9_999_999_999_000;

/** Isolated query client, transport doubles, and shell wrapper for tests. */
export type ReattacherTestContext = {
  queryClient: QueryClient;
  onError: ReturnType<typeof vi.fn>;
  eventTarget: EventTarget;
  state: ReattacherHarnessState;
  counts: ReattacherCallCounts;
  signals: ReattacherCallSignals;
  activateUser: (
    params: Readonly<{ userId: string; mainGeneration?: number }>,
  ) => Promise<JobScope>;
  ShellTree: (props: ShellTreeProps) => ReactElement;
};

function _createShellTree(options: {
  queryClient: QueryClient;
  onError: ReturnType<typeof vi.fn>;
  strict: boolean;
}): (props: ShellTreeProps) => ReactElement {
  const { queryClient, onError, strict } = options;
  return ({ showShell = true, children }: ShellTreeProps): ReactElement => {
    return createElement(
      ShellHost,
      { queryClient, onError, strict, showShell },
      children,
    );
  };
}

function _makeDesktopPlatformDeps(state: ReattacherHarnessState) {
  return {
    isOnline: () => {
      return state.online;
    },
    isDesktop: () => {
      return true;
    },
    isDesktopHost: () => {
      return true;
    },
    isIpcBridgeAvailable: () => {
      return state.ipcAvailable;
    },
    waitForPlatform: async () => {
      return "desktop" as const;
    },
  };
}

function _configureDesktopSeams(options: {
  state: ReattacherHarnessState;
  counts: ReattacherCallCounts;
  signals: ReattacherCallSignals;
  eventTarget: EventTarget;
}): void {
  const { state, counts, signals, eventTarget } = options;
  const shared = _makeDesktopPlatformDeps(state);
  JobSession.__configureForTests({
    ...shared,
    now: Date.now,
    eventTarget,
    callDesktopSession: async () => {
      return readDesktopSessionFromState(state);
    },
  });
  JobTransport.__configureForTests({
    ...shared,
    desktopIpcTimeoutMs: 600_000,
    callIpcExecute: async (req, signal) => {
      const reply = dispatchIpcJobRequest({
        req,
        signal,
        state,
        counts,
        signals,
      });
      return await raceWithAbort({ promiseOrValue: reply, signal });
    },
  });
}

function _makeActivateUser(
  state: ReattacherHarnessState,
): ReattacherTestContext["activateUser"] {
  return async (params) => {
    state.userId = params.userId;
    state.mainGen = params.mainGeneration ?? state.mainGen;
    await act(async () => {
      JobSession.observe("SIGNED_IN", params.userId);
      await JobSession.recheck();
      await vi.advanceTimersByTimeAsync(0);
    });
    const scope = JobSession.getSnapshot().scope;
    if (!scope) {
      throw new Error("Expected ready JobSession scope");
    }
    return scope;
  };
}

function _makeWebSession(userId: string): Session {
  return {
    access_token: "test-token",
    refresh_token: "refresh-token",
    expires_in: 3600,
    expires_at: Math.floor(WEB_EXPIRES_MS / 1000),
    token_type: "bearer",
    user: {
      id: userId,
      app_metadata: {},
      user_metadata: {},
      aud: "",
      created_at: "",
    },
  };
}

function _makeWebPlatformDeps() {
  return {
    isOnline: () => {
      return true;
    },
    isDesktop: () => {
      return false;
    },
    isDesktopHost: () => {
      return false;
    },
    isIpcBridgeAvailable: () => {
      return false;
    },
    waitForPlatform: async () => {
      return "web" as const;
    },
  };
}

/** Creates an isolated QueryClient, desktop seams, and root shell wrapper. */
export function createReattacherContext(
  options?: CreateReattacherContextOptions,
): ReattacherTestContext {
  const queryClient = new QueryClient();
  const onError = vi.fn();
  const eventTarget = new EventTarget();
  const state = buildHarnessState(options);
  const counts: ReattacherCallCounts = {
    unfinished: 0,
    byId: new Map(),
    cancel: 0,
    wake: 0,
  };
  const signals: ReattacherCallSignals = { unfinished: [], byId: [] };
  _configureDesktopSeams({ state, counts, signals, eventTarget });
  const ShellTree = _createShellTree({
    queryClient,
    onError,
    strict: options?.strict ?? false,
  });
  return {
    queryClient,
    onError,
    eventTarget,
    state,
    counts,
    signals,
    activateUser: _makeActivateUser(state),
    ShellTree,
  };
}

/** Configures web `JobSession` and `JobTransport` seams for discovery tests. */
export function configureWebDiscoveryTransport(options: {
  userId: string;
  onFetch: (
    input: RequestInfo | URL,
    signal?: AbortSignal,
  ) => Promise<Response>;
}): void {
  const { userId, onFetch } = options;
  const webSession = _makeWebSession(userId);
  const webPlatform = _makeWebPlatformDeps();
  const sessionResult = async () => {
    return { kind: "session" as const, userId, expiresAt: WEB_EXPIRES_MS };
  };
  JobSession.__configureForTests({
    ...webPlatform,
    now: Date.now,
    eventTarget: new EventTarget(),
    readWebSession: sessionResult,
    refreshWebSession: sessionResult,
  });
  JobTransport.__configureForTests({
    ...webPlatform,
    getWebSession: async () => {
      return { data: { session: webSession }, error: null };
    },
    getSupabaseUrl: () => {
      return "https://example.supabase.co";
    },
    getSupabaseAnonKey: () => {
      return "anon-key";
    },
    fetchImpl: (input, init) => {
      return onFetch(input, init?.signal ?? undefined);
    },
  });
}
