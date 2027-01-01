import type {
  BackgroundJobSessionRequest,
  DesktopSession,
} from "$/platform/ipc/contracts/BackgroundJobContracts.ts";
import type { Platform } from "$/platform/types/Platform.types.ts";

/**
 * Immutable session scope for an authenticated web session.
 *
 * `generation` is local to the app and advances on every sign-out, explicit
 * sign-in, or user change so background job work cannot cross session
 * boundaries even for the same user UUID.
 */
export type WebJobScope = Readonly<{
  platform: "web";
  userId: string;
  generation: number;
}>;

/**
 * Immutable session scope for an authenticated desktop session.
 *
 * Carries both the app-local `generation` and Bun-main's `mainGeneration` so
 * a main-process session reset retires renderer job state even for the same
 * user UUID.
 */
export type DesktopJobScope = Readonly<{
  platform: "desktop";
  userId: string;
  generation: number;
  mainGeneration: number;
}>;

/** Non-secret ownership scope for background job access on web or desktop. */
export type JobScope = WebJobScope | DesktopJobScope;

/**
 * Fenced work ticket pairing a {@link JobScope} with the `JobSession` revision
 * active when the operation or recovery check started.
 */
export type JobTicket = Readonly<{
  scope: JobScope;
  revision: number;
}>;

/**
 * Readiness state reported by `JobSession.getSnapshot()`.
 *
 * - `checking`: ownership is being verified and no request may start yet.
 * - `signedOut`: no user owns background work.
 * - `suspended`: the owner is known but its session is offline or expired, so
 *   requests wait for recovery.
 * - `ready`: the owner's session is verified and requests may run.
 */
export type JobSessionState = "checking" | "signedOut" | "suspended" | "ready";

/**
 * Referentially stable, non-secret snapshot published by `JobSession`.
 *
 * Consumed by background job clients, hooks, and stores to gate requests and
 * retire cached state whenever ownership or readiness changes.
 */
export type JobSessionSnapshot = Readonly<{
  scope?: JobScope;
  state: JobSessionState;
  revision: number;
}>;

/**
 * Non-secret outcome of reading the current browser Supabase session during
 * web `JobSession` verification.
 */
export type WebSessionReadResult =
  | { kind: "session"; userId: string; expiresAt: number }
  | { kind: "signedOut" }
  | { kind: "failed" };

/**
 * Non-secret outcome of a guarded forced browser session refresh during
 * `JobSession` suspension recovery.
 */
export type WebSessionRefreshResult = WebSessionReadResult;

/**
 * Pluggable forced-refresh callback for recovering a suspended web
 * {@link JobTicket} without coupling `JobSession` to a session refresher.
 */
export type JobSessionWebRefresher = (
  ticket: Readonly<JobTicket>,
) => Promise<WebSessionRefreshResult>;

/**
 * Injectable environment and transport dependencies for `JobSession`, used
 * with defaults in production and test doubles in unit tests.
 */
export type JobSessionDeps = {
  now: () => number;
  isOnline: () => boolean;
  eventTarget: EventTarget | undefined;
  waitForPlatform: (signal?: AbortSignal) => Promise<Platform>;
  isDesktopHost: () => boolean;
  isDesktop: () => boolean;
  isIpcBridgeAvailable: () => boolean;
  readWebSession: () => Promise<WebSessionReadResult>;
  refreshWebSession: JobSessionWebRefresher;
  callDesktopSession: (
    request: Readonly<BackgroundJobSessionRequest>,
    signal?: AbortSignal,
  ) => Promise<DesktopSession>;
};

/**
 * Internal verification callbacks built by `JobSessionCommitHelpers` and
 * passed by `JobSessionStateHelpers` into `JobSessionVerifyHelpers`, so
 * snapshot commits and timer scheduling stay in the commit helpers.
 */
export type JobSessionVerifyContext = {
  deps: Readonly<JobSessionDeps>;
  expectedUserId: string;
  canForceRefresh: () => boolean;
  beginForcedRefresh: () => void;
  signal: AbortSignal;
  isEpochCurrent: () => boolean;
  getCurrentSnapshot: () => JobSessionSnapshot;
  needsFreshGeneration: () => boolean;
  requiresForcedRefresh: () => boolean;
  nextLocalGeneration: () => number;
  commitReady: (scope: JobScope) => void;
  commitSuspended: (scope: JobScope) => void;
  commitSignedOut: () => void;
  keepChecking: () => void;
};
