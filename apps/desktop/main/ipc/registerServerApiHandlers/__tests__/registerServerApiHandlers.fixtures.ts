/*
 * Shared in-memory IPC server + auth harness fixtures for
 * registerServerApiHandlers unit test suites using synthetic valid UUIDs.
 */

import { vi } from "vitest";
import {
  __setIpcBridgeForTests,
  callIpc,
} from "../../../../../../shared/platform/ipc/client";
import { AuthContracts } from "../../../../../../shared/platform/ipc/contracts/AuthContracts";
import { createPartialDoubleForTest } from "../../../../../../shared/test-utils/createPartialDoubleForTest";
import { createIpcServer } from "../../createIpcServer/createIpcServer";
import {
  makeInMemoryKeychain,
  makeJsonResponse,
  makeOkTokenResponse,
} from "../../registerAuthHandlers/__tests__/registerAuthHandlers.fixtures";
import {
  createAuthState,
  registerAuthHandlers,
} from "../../registerAuthHandlers/registerAuthHandlers";
import { registerServerApiHandlers } from "../registerServerApiHandlers";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { ReplyEnvelope, RequestEnvelope } from "$/platform/ipc/envelopes";
import type { AuthFetch } from "../../registerAuthHandlers/AuthSessionHelpers";
import type {
  AuthState,
  JobAuth,
} from "../../registerAuthHandlers/registerAuthHandlers";

/** Synthetic valid UUID for user A. */
export const USER_A_ID = "11111111-1111-4111-8111-111111111111";

/** Synthetic valid UUID for user B. */
export const USER_B_ID = "22222222-2222-4222-8222-222222222222";

/** Synthetic valid UUID for job 1. */
export const JOB_1_ID = "33333333-3333-4333-8333-333333333333";

/** Synthetic valid UUID for job 2. */
export const JOB_2_ID = "44444444-4444-4444-8444-444444444444";

/** Synthetic valid UUID for workspace 1. */
export const WORKSPACE_1_ID = "55555555-5555-4555-8555-555555555555";

/** Synthetic valid UUID for dataset 1. */
export const DATASET_1_ID = "66666666-6666-4666-8666-666666666666";

/** Synthetic private value that must never cross IPC or logs. */
export const PRIVATE_SENTINEL = "synthetic-private-address-and-key";

/** Builds a valid projected `background_jobs` row with optional overrides. */
export function makeJobRow(
  overrides: Readonly<Partial<BackgroundJob.T<"DBRead">>> = {},
): BackgroundJob.T<"DBRead"> {
  return {
    attempt_count: 1,
    created_at: "2026-12-20T10:00:00.000000+00:00",
    created_by: USER_A_ID,
    dataset_id: DATASET_1_ID,
    error_code: null,
    finished_at: null,
    heartbeat_at: null,
    id: JOB_1_ID,
    job_type: "geocode_dataset",
    progress_current: 2,
    progress_total: 10,
    result: null,
    started_at: "2026-12-20T10:00:01.000000+00:00",
    status: "running",
    updated_at: "2026-12-20T10:00:02.000000+00:00",
    workspace_id: WORKSPACE_1_ID,
    ...overrides,
  };
}

/** Builds a real `Response` whose body reading or cancellation throws. */
export function makeThrowingBodyResponse(
  options: Readonly<{
    status: number;
    cancelMode?: "resolve" | "syncThrow" | "reject";
    onCancel?: () => void;
    onRead?: () => void;
  }>,
): Response {
  const { status, cancelMode = "resolve", onCancel, onRead } = options;
  const response = new Response(status === 204 ? null : PRIVATE_SENTINEL, {
    status,
  });
  Object.defineProperty(response, "text", {
    value: () => {
      onRead?.();
      throw new Error(`text:${PRIVATE_SENTINEL}`);
    },
  });
  Object.defineProperty(response, "json", {
    value: () => {
      onRead?.();
      return Promise.reject(new Error(`json:${PRIVATE_SENTINEL}`));
    },
  });
  Object.defineProperty(response, "body", {
    value: {
      cancel: () => {
        onCancel?.();
        if (cancelMode === "syncThrow") {
          throw new Error(`sync-cancel:${PRIVATE_SENTINEL}`);
        }
        if (cancelMode === "reject") {
          return Promise.reject(new Error(`async-cancel:${PRIVATE_SENTINEL}`));
        }
        return Promise.resolve();
      },
    },
  });
  return response;
}

/** Options for wiring the full desktop IPC + auth + server-api harness. */
export type DesktopApiHarnessOptions = {
  apiFetch?: typeof fetch;
  authFetch?: AuthFetch;
  keychainEntries?: Readonly<Record<string, string>>;
  onAuthenticated?: (
    accessToken: string,
    userId: string,
    isCurrent: () => boolean,
  ) => Promise<void> | void;
  onOfflineSessionRestored?: (userId: string) => Promise<void> | void;
  onSignedOut?: () => Promise<void> | void;
  now?: () => number;
};

/** Full in-memory IPC harness connecting `callIpc` to auth and server-api. */
export type DesktopApiHarness = {
  authState: AuthState;
  jobAuth: JobAuth;
  apiFetch: ReturnType<typeof vi.fn<typeof fetch>>;
  authFetch: ReturnType<typeof vi.fn<AuthFetch>>;
  signInUser: (userId: string) => Promise<void>;
  replyRaw: (channel: string, result: unknown) => void;
};

function _installTestIpcBridge(
  options: Readonly<{
    serverInbox: Map<string, (message: unknown) => void>;
    replyListeners: Map<string, Map<string, (message: unknown) => void>>;
    dispatchReply: (channel: string, message: unknown) => void;
  }>,
): void {
  const { serverInbox, replyListeners, dispatchReply } = options;
  __setIpcBridgeForTests({
    send: (channel, message) => {
      const handler = serverInbox.get(channel);
      if (handler === undefined) {
        const envelope = message as RequestEnvelope;
        dispatchReply(`${channel}.reply`, {
          id: envelope.id,
          ok: false,
          error: `No handler registered for ${channel}`,
        });
        return;
      }
      handler(message);
    },
    once: (channel, callback, requestId) => {
      const id = requestId ?? "__single__";
      const channelMap =
        replyListeners.get(channel) ??
        new Map<string, (message: unknown) => void>();
      channelMap.set(id, callback);
      replyListeners.set(channel, channelMap);
      return () => {
        channelMap.delete(id);
      };
    },
  });
}

function _createInMemoryIpcBridge(): {
  server: ReturnType<typeof createIpcServer>;
  replyRaw: (channel: string, result: unknown) => void;
} {
  const serverInbox = new Map<string, (message: unknown) => void>();
  const replyListeners = new Map<
    string,
    Map<string, (message: unknown) => void>
  >();
  const dispatchReply = (channel: string, message: unknown) => {
    const reply = message as ReplyEnvelope;
    const channelMap = replyListeners.get(channel);
    const listener = channelMap?.get(reply.id);
    if (listener !== undefined) {
      channelMap?.delete(reply.id);
      listener(message);
    }
  };
  const server = createIpcServer({
    on: (channel, callback) => {
      serverInbox.set(channel, callback);
    },
    send: (channel, message) => {
      dispatchReply(channel, message);
    },
  });
  _installTestIpcBridge({ serverInbox, replyListeners, dispatchReply });
  return {
    server,
    replyRaw: (channel: string, result: unknown) => {
      serverInbox.set(channel, (raw: unknown) => {
        const envelope = raw as RequestEnvelope;
        dispatchReply(`${channel}.reply`, {
          id: envelope.id,
          ok: true,
          result,
        });
      });
    },
  };
}

function _createTestAuthFetch(
  override: AuthFetch | undefined,
): ReturnType<typeof vi.fn<AuthFetch>> {
  let tokenSeq = 0;
  return vi.fn<AuthFetch>(async (input, init) => {
    if (override !== undefined) {
      return override(input, init);
    }
    tokenSeq += 1;
    const body = JSON.parse(init.body) as { email?: string };
    const userId = body.email?.startsWith(USER_B_ID) ? USER_B_ID : USER_A_ID;
    return makeJsonResponse(
      makeOkTokenResponse({ userId, accessToken: `tok-${userId}-${tokenSeq}` })
        .body,
    );
  });
}

function _createTestApiFetch(
  override: typeof fetch | undefined,
): ReturnType<typeof vi.fn<typeof fetch>> {
  return vi.fn<(...args: Parameters<typeof fetch>) => Promise<Response>>(
    async (input, init) => {
      if (override !== undefined) {
        return override(input, init);
      }
      return new Response(null, { status: 204 });
    },
  );
}

async function _signInTestUser(userId: string): Promise<void> {
  await callIpc(AuthContracts.signIn, {
    email: `${userId}@example.test`,
    password: "secret",
  });
}

/**
 * Connects `callIpc` through the real `createIpcServer` to both
 * `registerAuthHandlers` and `registerServerApiHandlers` sharing one
 * `authState` and `jobAuth`. Missing handlers reject immediately without
 * hanging.
 */
export function makeDesktopApiHarness(
  options: Readonly<DesktopApiHarnessOptions> = {},
): DesktopApiHarness {
  const { server, replyRaw } = _createInMemoryIpcBridge();
  const { keychain } = makeInMemoryKeychain({
    initialEntries: options.keychainEntries,
  });
  const authState = createAuthState();
  const authFetch = _createTestAuthFetch(options.authFetch);
  const apiFetch = _createTestApiFetch(options.apiFetch);
  const jobAuth = registerAuthHandlers({
    server,
    keychain,
    authState,
    hooks: {
      onAuthenticated: options.onAuthenticated,
      onOfflineSessionRestored: options.onOfflineSessionRestored,
      onSignedOut: options.onSignedOut,
    },
    overrides: {
      supabaseUrl: "https://api.example.test",
      supabaseAnonKey: "test-key",
      fetchFn: authFetch,
    },
  });
  registerServerApiHandlers(server, {
    supabaseUrl: "https://api.example.test",
    supabaseAnonKey: "test-key",
    authState,
    jobAuth,
    fetchImpl: createPartialDoubleForTest<typeof fetch>(apiFetch),
    now: options.now,
  });
  return {
    authState,
    jobAuth,
    apiFetch,
    authFetch,
    signInUser: _signInTestUser,
    replyRaw,
  };
}
