import { AvaQueryProvider } from "@avandar/query-hooks";
import { where } from "@avandar/utils";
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
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { JobProgressPanel } from "@/components/JobProgressPanel/JobProgressPanel";
import { useBackgroundJob } from "@/hooks/jobs/useBackgroundJob/useBackgroundJob";
import { JobProgressStore } from "@/lib/utils/state/JobProgressStore/JobProgressStore";
import { WatchedBackgroundJobsStore } from "@/lib/utils/state/WatchedBackgroundJobsStore/WatchedBackgroundJobsStore";
import { act, renderHook } from "@/test-utils";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { JobScope } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { QueryKey } from "@tanstack/react-query";
import type { ReactNode } from "react";

/** Synthetic signed-in user UUID for primary session owner tests. */
export const USER_A_ID = "11111111-1111-4111-8111-111111111111";
/** Synthetic signed-in user UUID for cross-account isolation tests. */
export const USER_B_ID = "55555555-5555-4555-8555-555555555555";
/** Primary synthetic background job UUID used across hook tests. */
export const JOB_1_ID =
  "33333333-3333-4333-8333-333333333333" as BackgroundJob.Id;
/** Secondary synthetic background job UUID for multi-ID and ABA tests. */
export const JOB_2_ID =
  "66666666-6666-4666-8666-666666666666" as BackgroundJob.Id;
/** Primary synthetic dataset UUID used for scoped invalidation tests. */
export const DATASET_A_ID =
  "22222222-2222-4222-8222-222222222222" as Dataset.Id;
/** Secondary dataset UUID that must stay fresh on Dataset A finish. */
export const DATASET_B_ID =
  "99999999-9999-4999-8999-999999999999" as Dataset.Id;
/** Synthetic saved found-location records preserved across invalidation. */
export const SAVED_LOCATIONS = [{ id: "loc-1", addressKey: "addr-1" }];
const FUTURE_MS = 9_999_999_999_000;
const testI18n = setupI18n({ locale: "en", messages: { en: {} } });
type RowOverrides = Readonly<Partial<BackgroundJob.T<"DBRead">>>;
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
  byIdHandler: ByIdHandler;
  wakeHandler: WakeHandler;
};
function _alwaysTrue(): boolean {
  return true;
}
function _defaultById(): JobReply {
  return rowsReply(makeRunningRow());
}
function _defaultWake(): JobReply {
  return { kind: "accepted", status: 204, data: null };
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
      const { userId } = req.owner;
      if (req.op.kind === "byId") {
        return await getById({ jobId: req.op.jobId, userId, signal });
      }
      return req.op.kind === "wake"
        ? await wake({ userId, now: Date.now(), signal })
        : { kind: "failure", reason: "invalid", status: 0, data: null };
    },
  });
}
function _createHarness(options?: {
  initialById?: ByIdHandler;
  initialWake?: WakeHandler;
}) {
  const state: HarnessState = {
    userId: undefined,
    mainGen: 1,
    ipcAvailable: true,
    sessionOffline: false,
    byIdHandler: options?.initialById ?? _defaultById,
    wakeHandler: options?.initialWake ?? _defaultWake,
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
      return JobSession.getSnapshot().scope!;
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
}) {
  return function Wrapper({ children }: Readonly<{ children: ReactNode }>) {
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
/** Builds a valid raw `background_jobs` DB row fixture with overrides. */
export function makeJobRow(
  overrides?: RowOverrides,
): BackgroundJob.T<"DBRead"> {
  return createBackgroundJobFixture({
    id: JOB_1_ID,
    created_by: USER_A_ID,
    dataset_id: DATASET_A_ID,
    ...overrides,
  });
}
/** Builds a parsed `BackgroundJob.T` model fixture with overrides. */
export function makeJobModel(overrides?: RowOverrides): BackgroundJob.T {
  return BackgroundJobParsers.fromDBReadToModelRead(makeJobRow(overrides));
}
/** Builds a single-row `rows` reply wrapping `row`. */
export function rowsReply(row: BackgroundJob.T<"DBRead">): JobReply {
  return { kind: "rows", rows: [row] };
}
/** Builds a running DB row with a fresh heartbeat at current fake time. */
export function makeRunningRow(
  overrides?: RowOverrides,
): BackgroundJob.T<"DBRead"> {
  return makeJobRow({
    status: "running",
    heartbeat_at: new Date(Date.now()).toISOString(),
    ...overrides,
  });
}
/** Creates a manually resolvable deferred promise for async race tests. */
export function makeDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}
/** Advances fake timers inside `act` and settles queued promises cleanly. */
export async function advanceTimers(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
/** Resolves a deferred promise inside `act` and flushes queued microtasks. */
export async function settleDeferred<T>(
  deferred: Readonly<{ resolve: (value: T) => void }>,
  value: T,
): Promise<void> {
  await act(async () => {
    deferred.resolve(value);
    await vi.advanceTimersByTimeAsync(0);
  });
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
/** Returns the four exact dataset outcome query keys invalidated on finish. */
export function getDatasetOutcomeKeys(datasetId: Dataset.Id) {
  return {
    foundKey: GeocodedAddressClient.QueryKeys.getAllByDatasetId({ datasetId }),
    settingsKey: DatasetGeocodingBindingClient.QueryKeys.getByDatasetId({
      datasetId,
    }),
    columnsKey: DatasetColumnClient.QueryKeys.getAll(
      where("dataset_id", "eq", datasetId),
    ),
    datasetKey: DatasetClient.QueryKeys.getById({ id: datasetId }),
  };
}
/** Seeds all four dataset outcome queries and spies on cancel/invalidate. */
export function setupDatasetInvalidationTracking(options: {
  queryClient: QueryClient;
  datasetId: Dataset.Id;
  onCancel?: (queryKey: QueryKey) => Promise<void> | void;
}) {
  const { queryClient, datasetId, onCancel } = options;
  const keys = getDatasetOutcomeKeys(datasetId);
  queryClient.setQueryData(keys.foundKey, SAVED_LOCATIONS);
  queryClient.setQueryData(keys.settingsKey, { id: "binding-a" });
  queryClient.setQueryData(keys.columnsKey, [{ id: "col-a" }]);
  queryClient.setQueryData(keys.datasetKey, { id: datasetId });
  const invalidated: QueryKey[] = [];
  const cancelled: QueryKey[] = [];
  const origCancel = queryClient.cancelQueries.bind(queryClient);
  const origInv = queryClient.invalidateQueries.bind(queryClient);
  vi.spyOn(queryClient, "cancelQueries").mockImplementation(async (f, o) => {
    if (f?.queryKey) {
      cancelled.push(f.queryKey);
      await onCancel?.(f.queryKey);
    }
    return await origCancel(f, o);
  });
  vi.spyOn(queryClient, "invalidateQueries").mockImplementation((f, o) => {
    if (f?.queryKey) {
      invalidated.push(f.queryKey);
    }
    return origInv(f, o);
  });
  return { keys, invalidated, cancelled };
}
/** Creates an isolated QueryClient, controlled transport, and hook mounter. */
export function createJobTestContext(
  options?: Readonly<{
    initialById?: ByIdHandler;
    initialWake?: WakeHandler;
    strict?: boolean;
    showPanel?: boolean;
  }>,
) {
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
