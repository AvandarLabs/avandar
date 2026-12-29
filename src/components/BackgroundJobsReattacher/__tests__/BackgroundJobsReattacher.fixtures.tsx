/**
 * Controlled desktop transport harness and React shell wrapper builder for
 * `BackgroundJobsReattacher` integration tests.
 */
import { AvaQueryProvider } from "@avandar/query-hooks";
import { setupI18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { vi } from "vitest";
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { BackgroundJobsReattacher } from "@/components/BackgroundJobsReattacher/BackgroundJobsReattacher";
import { JobProgressPanel } from "@/components/JobProgressPanel/JobProgressPanel";
import { useBackgroundJobLifecycle } from "@/hooks/jobs/useBackgroundJobLifecycle/useBackgroundJobLifecycle";
import { act } from "@/test-utils";
import {
  buildHarnessState,
  dispatchIpcJobRequest,
  raceWithAbort,
  readDesktopSessionFromState,
} from "./BackgroundJobsReattacher.testHelpers";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type {
  CreateReattacherContextOptions,
  ReattacherCallCounts,
  ReattacherCallSignals,
  ReattacherHarnessState,
} from "./BackgroundJobsReattacher.testHelpers";
import type { Session } from "@supabase/supabase-js";
import type { ReactElement, ReactNode } from "react";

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

const testI18n = setupI18n({ locale: "en", messages: { en: {} } });

/** Props accepted by the test shell tree wrapper component. */
export type ShellTreeProps = Readonly<{
  showShell?: boolean;
  children?: ReactNode;
}>;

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

type Props = ShellTreeProps &
  Readonly<{
    queryClient: QueryClient;
    onError: ReturnType<typeof vi.fn>;
    strict: boolean;
  }>;

function ShellHost({
  queryClient,
  onError,
  strict,
  showShell = true,
  children,
}: Props): ReactElement {
  useBackgroundJobLifecycle(queryClient);
  const inner = (
    <MantineProvider>
      <I18nProvider i18n={testI18n}>
        <AvaQueryProvider onError={onError}>
          <QueryClientProvider client={queryClient}>
            {showShell ? (
              <>
                <BackgroundJobsReattacher />
                <JobProgressPanel />
              </>
            ) : null}
            {children}
          </QueryClientProvider>
        </AvaQueryProvider>
      </I18nProvider>
    </MantineProvider>
  );
  return strict ? <StrictMode>{inner}</StrictMode> : inner;
}

function _createShellTree(options: {
  queryClient: QueryClient;
  onError: ReturnType<typeof vi.fn>;
  strict: boolean;
}): (props: ShellTreeProps) => ReactElement {
  const { queryClient, onError, strict } = options;
  return ({ showShell = true, children }: ShellTreeProps): ReactElement => {
    return (
      <ShellHost
        queryClient={queryClient}
        onError={onError}
        strict={strict}
        showShell={showShell}
      >
        {children}
      </ShellHost>
    );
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
  const shared = {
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
  const activateUser = async (
    params: Readonly<{ userId: string; mainGeneration?: number }>,
  ): Promise<JobScope> => {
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
    activateUser,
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
  const expiresMs = 9_999_999_999_000;
  const webSession: Session = {
    access_token: "test-token",
    refresh_token: "refresh-token",
    expires_in: 3600,
    expires_at: Math.floor(expiresMs / 1000),
    token_type: "bearer",
    user: {
      id: userId,
      app_metadata: {},
      user_metadata: {},
      aud: "",
      created_at: "",
    },
  };
  const webPlatform = {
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
  const sessionResult = async () => {
    return { kind: "session" as const, userId, expiresAt: expiresMs };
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
