/**
 * React wrapper, panel query helpers, and test context builder for background
 * job cancellation reconciliation tests.
 */
import { AvaQueryProvider } from "@avandar/query-hooks";
import { setupI18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, screen } from "@testing-library/react";
import { vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { JobProgressPanel } from "@/components/JobProgressPanel/JobProgressPanel";
import { useBackgroundJob } from "@/hooks/jobs/useBackgroundJob/useBackgroundJob";
import { act, renderHook } from "@/test-utils";
import {
  configureCancelTransport,
  createCancelFixtureState,
} from "./useBackgroundJob.cancel.testHelpers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { UseBackgroundJobResult } from "@/hooks/jobs/useBackgroundJob/useBackgroundJob";
import type { CancelFixtureState } from "./useBackgroundJob.cancel.testHelpers";
import type { RenderHookResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";

export {
  ACCOUNT_B_ID,
  CREATOR_NO_DATASET_ID,
  DATASET_EDITOR_ID,
  DATASET_VIEWER_ID,
  REMOVED_CREATOR_ID,
} from "./useBackgroundJob.cancel.testHelpers";
export type {
  ByIdInterceptor,
  CancelFixtureState,
  CancelInterceptor,
  SyntheticLocation,
} from "./useBackgroundJob.cancel.testHelpers";

/** Isolated query client, fixture, and hook mounter for cancel tests. */
export type CancelTestContext = {
  state: CancelFixtureState;
  queryClient: QueryClient;
  onError: ReturnType<typeof vi.fn>;
  wrapper: (props: Readonly<{ children: ReactNode }>) => ReactElement;
  activateUser: (params: {
    userId: string;
    mainGeneration?: number;
  }) => Promise<JobScope>;
  mountJob: (
    jobId: BackgroundJob.Id | undefined,
    mountOptions?: Readonly<{ showPanel?: boolean }>,
  ) => RenderHookResult<
    UseBackgroundJobResult,
    { jobId: BackgroundJob.Id | undefined }
  >;
};

const testI18n = setupI18n({ locale: "en", messages: { en: {} } });

function _makeWrapper(options: {
  queryClient: QueryClient;
  onError: ReturnType<typeof vi.fn>;
  showPanel: boolean;
}): (props: Readonly<{ children: ReactNode }>) => ReactElement {
  return ({ children }: Readonly<{ children: ReactNode }>): ReactElement => {
    return (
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
  };
}

function _makeActivateUser(
  state: CancelFixtureState,
): CancelTestContext["activateUser"] {
  return async (params) => {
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
  };
}

function _makeMountJob(options: {
  queryClient: QueryClient;
  onError: ReturnType<typeof vi.fn>;
}): CancelTestContext["mountJob"] {
  const { queryClient, onError } = options;
  return (jobId, mountOptions) => {
    const wrapper = _makeWrapper({
      queryClient,
      onError,
      showPanel: mountOptions?.showPanel ?? true,
    });
    return renderHook(
      (props: { jobId: BackgroundJob.Id | undefined }) => {
        return useBackgroundJob(props.jobId);
      },
      { wrapper, initialProps: { jobId } },
    );
  };
}

/** Returns rendered panel text across live status and alert indicators. */
export function panelText(): string {
  const nodes = [
    ...screen.queryAllByRole("status"),
    ...screen.queryAllByRole("alert"),
  ];
  return nodes
    .map((node) => {
      return node.textContent ?? "";
    })
    .join("\n");
}

/** Returns the active Cancel button in the panel, or `null` when absent. */
export function cancelButton(): HTMLButtonElement | null {
  return screen.queryByRole("button", { name: /^Cancel/i });
}

/** Clicks the panel Cancel button twice to verify atomic double-click guard. */
export function clickCancelTwice(): void {
  const button = cancelButton();
  if (button === null) {
    throw new Error("Expected visible Cancel button before clicking");
  }
  act(() => {
    fireEvent.click(button);
    fireEvent.click(button);
  });
}

/** Creates an authorized in-memory fixture, query client, and panel wrapper. */
export function createCancelTestContext(options?: {
  initialRow?: BackgroundJob.T<"DBRead">;
  abortRejects?: boolean;
}): CancelTestContext {
  const state = createCancelFixtureState(options);
  configureCancelTransport(state);
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { gcTime: Infinity },
      mutations: { gcTime: Infinity },
    },
  });
  const onError = vi.fn();
  return {
    state,
    queryClient,
    onError,
    wrapper: _makeWrapper({ queryClient, onError, showPanel: false }),
    activateUser: _makeActivateUser(state),
    mountJob: _makeMountJob({ queryClient, onError }),
  };
}
