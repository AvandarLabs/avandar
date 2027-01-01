/**
 * Shared web `JobSession` and `JobTransport` test harness for wake and cancel
 * `AbortSignal` ownership and stale refresh fencing tests.
 */
import { JobTransport } from "$/ServerApiClient";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { Platform } from "$/platform/types/Platform.types";
import type { Session } from "@supabase/supabase-js";

const WEB_FLAGS = {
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
};

/** Builds a synthetic valid Supabase web `Session` for abort fencing tests. */
export function makeWebAbortSession(options: {
  userId: string;
  token: string;
}): Session {
  return {
    access_token: options.token,
    refresh_token: `ref-${options.token}`,
    expires_in: 3600,
    expires_at: Math.floor((Date.now() + 3_600_000) / 1000),
    token_type: "bearer",
    user: {
      id: options.userId,
      app_metadata: {},
      user_metadata: {},
      aud: "",
      created_at: "",
    },
  };
}

/** Options for wiring web `JobSession` and `JobTransport` in abort tests. */
export type ConfigureWebAbortTransportOptions = {
  userId: string;
  waitForPlatform?: (signal?: AbortSignal) => Promise<Platform>;
  getWebSession?: () => Promise<{
    data: { session: Session | null };
    error: null;
  }>;
  fetchImpl: typeof fetch;
};

/** Configures web `JobSession` and `JobTransport` with injectable probes. */
export function configureWebAbortTransport(
  options: ConfigureWebAbortTransportOptions,
): void {
  const session = makeWebAbortSession({
    userId: options.userId,
    token: "tok-1",
  });
  const readWebSession = async () => {
    return {
      kind: "session" as const,
      userId: options.userId,
      expiresAt: Date.now() + 3_600_000,
    };
  };
  JobSession.__configureForTests({
    ...WEB_FLAGS,
    now: Date.now,
    eventTarget: new EventTarget(),
    waitForPlatform: async () => {
      return "web";
    },
    readWebSession,
    refreshWebSession: readWebSession,
  });
  JobTransport.__configureForTests({
    ...WEB_FLAGS,
    waitForPlatform:
      options.waitForPlatform ??
      (async () => {
        return "web";
      }),
    getWebSession:
      options.getWebSession ??
      (async () => {
        return { data: { session }, error: null };
      }),
    getSupabaseUrl: () => {
      return "https://example.supabase.co";
    },
    getSupabaseAnonKey: () => {
      return "anon-key";
    },
    fetchImpl: options.fetchImpl,
  });
}
