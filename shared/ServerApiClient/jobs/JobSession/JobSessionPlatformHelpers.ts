import { AvaSupabase } from "$/db/supabase/AvaSupabase.ts";
import { callIpc, isIpcBridgeAvailable } from "$/platform/ipc/client.ts";
import { BackgroundJobContracts } from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import { isDesktop } from "$/platform/isDesktop.ts";
import { isNavigatorOnline } from "$/platform/isNavigatorOnline.ts";
import {
  isDesktopHost,
  waitForPlatform,
} from "$/platform/waitForPlatform/waitForPlatform.ts";
import type {
  BackgroundJobSessionRequest,
  DesktopSession,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type {
  JobScope,
  JobSessionDeps,
  JobTicket,
  WebSessionReadResult,
  WebSessionRefreshResult,
} from "$/ServerApiClient/jobs/JobSession/JobSession.types.ts";

const DESKTOP_INSPECT_IPC_TIMEOUT_MS = 15_000;
const DESKTOP_RECOVER_IPC_TIMEOUT_MS = 120_000;

function _isSameScope(
  leftScope: Readonly<JobScope>,
  rightScope: Readonly<JobScope>,
): boolean {
  if (
    leftScope.platform !== rightScope.platform ||
    leftScope.userId !== rightScope.userId ||
    leftScope.generation !== rightScope.generation
  ) {
    return false;
  }
  return leftScope.platform === "desktop" && rightScope.platform === "desktop"
    ? leftScope.mainGeneration === rightScope.mainGeneration
    : true;
}

function _normalizeUserId(userId: string | undefined): string | undefined {
  if (typeof userId !== "string") {
    return undefined;
  }
  const trimmed = userId.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function _defaultEventTarget(): EventTarget | undefined {
  const hostWindow = (globalThis as { window?: EventTarget }).window;
  return hostWindow !== undefined &&
    typeof hostWindow.addEventListener === "function" &&
    typeof hostWindow.removeEventListener === "function"
    ? hostWindow
    : undefined;
}

function _extractWebExpiryMs(expiresAtSeconds: number | undefined): number {
  return typeof expiresAtSeconds === "number" &&
    Number.isFinite(expiresAtSeconds)
    ? expiresAtSeconds * 1000
    : 0;
}

function _parseWebSessionRecord(session: unknown): WebSessionReadResult {
  if (session === null) {
    return { kind: "signedOut" };
  }
  if (typeof session !== "object") {
    return { kind: "failed" };
  }
  const record = session as { user?: { id?: string }; expires_at?: number };
  const userId = _normalizeUserId(record.user?.id);
  if (userId === undefined) {
    return { kind: "failed" };
  }
  return {
    kind: "session",
    userId,
    expiresAt: _extractWebExpiryMs(record.expires_at),
  };
}

async function _defaultReadWebSession(): Promise<WebSessionReadResult> {
  try {
    const reply = await AvaSupabase.db().auth.getSession();
    if (
      typeof reply !== "object" ||
      reply === null ||
      reply.error ||
      typeof reply.data !== "object" ||
      reply.data === null
    ) {
      return { kind: "failed" };
    }
    return _parseWebSessionRecord(reply.data.session);
  } catch {
    return { kind: "failed" };
  }
}

async function _defaultRefreshWebSession(options: {
  ticket: Readonly<JobTicket>;
  isCurrent: (scope: Readonly<JobScope>, revision: number) => boolean;
}): Promise<WebSessionRefreshResult> {
  const { ticket, isCurrent } = options;
  if (!isCurrent(ticket.scope, ticket.revision)) {
    return { kind: "failed" };
  }
  try {
    const { ServerApiSessionRefresher } =
      await import("$/ServerApiClient/ServerApiSessionRefresher.ts");
    if (!isCurrent(ticket.scope, ticket.revision)) {
      return { kind: "failed" };
    }
    const session = await ServerApiSessionRefresher.refreshForJobs(ticket, {
      isCurrent: (candidate) => {
        return isCurrent(candidate.scope, candidate.revision);
      },
    });
    if (!isCurrent(ticket.scope, ticket.revision)) {
      return { kind: "failed" };
    }
    if (session === undefined) {
      const live = await _defaultReadWebSession();
      if (!isCurrent(ticket.scope, ticket.revision)) {
        return { kind: "failed" };
      }
      return live.kind === "signedOut"
        ? { kind: "signedOut" }
        : { kind: "failed" };
    }
    return _parseWebSessionRecord(session);
  } catch {
    return { kind: "failed" };
  }
}

async function _defaultCallDesktopSession(
  request: Readonly<BackgroundJobSessionRequest>,
  signal?: AbortSignal,
): Promise<DesktopSession> {
  const controller = new AbortController();
  const onParentAbort = () => {
    controller.abort();
  };
  if (signal?.aborted) {
    controller.abort();
  } else {
    signal?.addEventListener("abort", onParentAbort, { once: true });
  }
  const timeoutMs =
    request.kind === "recover"
      ? DESKTOP_RECOVER_IPC_TIMEOUT_MS
      : DESKTOP_INSPECT_IPC_TIMEOUT_MS;
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  try {
    return await callIpc(
      BackgroundJobContracts.session,
      request,
      controller.signal,
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onParentAbort);
  }
}

function _createDefaultJobSessionDeps(
  options: Readonly<{
    isCurrent: (scope: Readonly<JobScope>, revision: number) => boolean;
  }>,
): JobSessionDeps {
  return {
    now: () => {
      return Date.now();
    },
    isOnline: isNavigatorOnline,
    eventTarget: _defaultEventTarget(),
    waitForPlatform: (signal) => {
      return waitForPlatform(signal);
    },
    isDesktopHost: () => {
      return isDesktopHost();
    },
    isDesktop: () => {
      return isDesktop();
    },
    isIpcBridgeAvailable: () => {
      return isIpcBridgeAvailable();
    },
    readWebSession: _defaultReadWebSession,
    refreshWebSession: (ticket) => {
      return _defaultRefreshWebSession({
        ticket,
        isCurrent: options.isCurrent,
      });
    },
    callDesktopSession: _defaultCallDesktopSession,
  };
}

/**
 * Low-level scope comparisons, lazy web auth readers, and bounded desktop
 * session IPC helpers used by `JobSession`, `JobSessionStateHelpers`,
 * `JobSessionCommitHelpers`, and `JobSessionVerifyHelpers`.
 */
export const JobSessionPlatformHelpers = {
  /** Compares two scopes by platform, user ID, and generation fields. */
  isSameScope: _isSameScope,
  /** Trims a user ID string and converts empty values to `undefined`. */
  normalizeUserId: _normalizeUserId,
  /** Builds default runtime dependencies for `JobSession`. */
  createDefaultDeps: _createDefaultJobSessionDeps,
};
