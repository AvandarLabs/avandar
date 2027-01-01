import { where } from "@avandar/utils";
import { vi } from "vitest";
import { BackgroundJobParsers } from "$/models/jobs/BackgroundJob/BackgroundJob";
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { DatasetGeocodingBindingClient } from "@/clients/datasets/DatasetGeocodingBindingClient/DatasetGeocodingBindingClient";
import { GeocodedAddressClient } from "@/clients/datasets/GeocodedAddressClient/GeocodedAddressClient";
import { act } from "@/test-utils";
import { createBackgroundJobFixture } from "@/test-utils/createBackgroundJobFixture";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { JobReply } from "$/platform/ipc/contracts/BackgroundJobContracts";
import type { Session } from "@supabase/supabase-js";
import type { QueryClient, QueryKey } from "@tanstack/react-query";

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

type RowOverrides = Readonly<Partial<BackgroundJob.T<"DBRead">>>;

/** Exact TanStack Query keys invalidated when a dataset job settles. */
export type DatasetOutcomeKeys = Record<
  "foundKey" | "settingsKey" | "columnsKey" | "datasetKey",
  QueryKey
>;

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
export function makeDeferred<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
} {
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

/** Returns the four exact dataset outcome query keys invalidated on finish. */
export function getDatasetOutcomeKeys(
  datasetId: Dataset.Id,
): DatasetOutcomeKeys {
  const { QueryKeys: geo } = GeocodedAddressClient;
  const { QueryKeys: binding } = DatasetGeocodingBindingClient;
  const { QueryKeys: col } = DatasetColumnClient;
  return {
    foundKey: geo.getAllByDatasetId({ datasetId }),
    settingsKey: binding.getByDatasetId({ datasetId }),
    columnsKey: col.getAll(where("dataset_id", "eq", datasetId)),
    datasetKey: DatasetClient.QueryKeys.getById({ id: datasetId }),
  };
}

/** Seeds all four dataset outcome queries and spies on cancel/invalidate. */
export function setupDatasetInvalidationTracking(options: {
  queryClient: QueryClient;
  datasetId: Dataset.Id;
  onCancel?: (queryKey: QueryKey) => Promise<void> | void;
}): {
  keys: DatasetOutcomeKeys;
  invalidated: QueryKey[];
  cancelled: QueryKey[];
} {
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
  vi.spyOn(queryClient, "cancelQueries").mockImplementation(
    async (filters, cancelOptions) => {
      if (filters?.queryKey) {
        cancelled.push(filters.queryKey);
        await onCancel?.(filters.queryKey);
      }
      return await origCancel(filters, cancelOptions);
    },
  );
  vi.spyOn(queryClient, "invalidateQueries").mockImplementation(
    (filters, invalidateOptions) => {
      if (filters?.queryKey) {
        invalidated.push(filters.queryKey);
      }
      return origInv(filters, invalidateOptions);
    },
  );
  return { keys, invalidated, cancelled };
}

const WEB_SESSION_EXPIRES_MS = 9_999_999_999_000;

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

function _makeWebSession(userId: string): Session {
  return {
    access_token: "test-token",
    refresh_token: "refresh-test-token",
    expires_in: 3600,
    expires_at: Math.floor(WEB_SESSION_EXPIRES_MS / 1000),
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

/** Configures `JobSession` and `JobTransport` for deterministic web tests. */
export function configureWebJobTransport(options: {
  userId: string;
  onFetch: (signal: AbortSignal | undefined) => Promise<Response>;
}): void {
  const { userId, onFetch } = options;
  const webSession = _makeWebSession(userId);
  const shared = _makeWebPlatformDeps();
  JobSession.__configureForTests({
    ...shared,
    now: Date.now,
    eventTarget: new EventTarget(),
    readWebSession: async () => {
      return { kind: "session", userId, expiresAt: WEB_SESSION_EXPIRES_MS };
    },
    refreshWebSession: async () => {
      return { kind: "session", userId, expiresAt: WEB_SESSION_EXPIRES_MS };
    },
  });
  JobTransport.__configureForTests({
    ...shared,
    getWebSession: async () => {
      return { data: { session: webSession }, error: null };
    },
    getSupabaseUrl: () => {
      return "https://example.supabase.co";
    },
    getSupabaseAnonKey: () => {
      return "anon-key";
    },
    fetchImpl: (_input, init) => {
      return onFetch(init?.signal ?? undefined);
    },
  });
}
