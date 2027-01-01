import { hasDefinedProps } from "@avandar/utils";
import { useEffect, useRef, useState } from "react";
import { isDesktop } from "$/platform/isDesktop";
import { isDesktopHost } from "$/platform/waitForPlatform/waitForPlatform";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { usePlatformInfo } from "@/hooks/usePlatformInfo/usePlatformInfo";
import { DataExplorerSessionKeys } from "@/views/DataExplorerApp/DataExplorerSessionKeys";
import type { User } from "$/models/User/User";
import type {
  AuthChangeEvent,
  Session as SupabaseSession,
  User as SupabaseUser,
} from "@supabase/supabase-js";
import type { AnyRouter } from "@tanstack/react-router";
import type { RefObject } from "react";

function _getTrimmedToken(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function _decodeJwtSessionId(accessToken: string): string | undefined {
  const parts = accessToken.split(".");
  if (parts.length !== 3 || !parts[1]) {
    return undefined;
  }
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const binary = globalThis.atob(padded);
    const bytes = Uint8Array.from(binary, (char) => {
      return char.charCodeAt(0);
    });
    const payload: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    );
    if (
      typeof payload === "object" &&
      payload !== null &&
      "session_id" in payload
    ) {
      return _getTrimmedToken(payload.session_id);
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function _getSessionIdFromSession(
  options: Readonly<{
    session: SupabaseSession | null | undefined;
    event: AuthChangeEvent;
  }>,
): string | undefined {
  const { session, event } = options;
  if (!session) {
    return undefined;
  }
  if (typeof session.access_token === "string") {
    const jwtSessionId = _decodeJwtSessionId(session.access_token);
    if (jwtSessionId !== undefined) {
      return jwtSessionId;
    }
  }
  if (event === "INITIAL_SESSION" || event === "SIGNED_IN") {
    return (
      _getTrimmedToken(session.refresh_token) ??
      _getTrimmedToken(session.access_token)
    );
  }
  return undefined;
}

function _notifyLocationScopeAuthChange(
  options: Readonly<{
    event: AuthChangeEvent;
    session: SupabaseSession | null | undefined;
  }>,
): void {
  const userId = options.session?.user?.id as User.Id | undefined;
  const sessionId = _getSessionIdFromSession(options);
  if (options.event === "TOKEN_REFRESHED") {
    const mirrorRefreshed = isDesktop();
    LocationReadScope.onAuthChange(
      options.event,
      userId,
      sessionId !== undefined
        ? { sessionId, mirrorRefreshed }
        : { mirrorRefreshed },
    );
    return;
  }
  if (sessionId !== undefined) {
    LocationReadScope.onAuthChange(options.event, userId, { sessionId });
    return;
  }
  LocationReadScope.onAuthChange(options.event, userId);
}

type AuthSessionOptions = {
  router: AnyRouter;
  pendingRedirectRef: RefObject<string | null>;
  onUserChange: (nextUser: SupabaseUser | undefined) => void;
};

type AuthChangeEventOptions = AuthSessionOptions & {
  event: AuthChangeEvent;
  newSession: SupabaseSession | null;
};

function _onAuthChangeEvent(options: AuthChangeEventOptions): void {
  const { event, newSession, router, pendingRedirectRef, onUserChange } =
    options;
  // Notify LocationReadScope before any UI-only offline early return so
  // revoked scopes and caches clear synchronously on every auth transition.
  _notifyLocationScopeAuthChange({ event, session: newSession });

  if (event === "SIGNED_OUT") {
    JobSession.observe("SIGNED_OUT", undefined);
    if (!AuthClient.isManuallySignedOut() && !navigator.onLine) {
      return;
    }
    // Clear the guard so the AI panel auto-opens again on next login.
    sessionStorage.removeItem(DataExplorerSessionKeys.aiPanelAutoOpened);
    onUserChange(undefined);
    return;
  }

  const nextUser = newSession?.user ?? undefined;
  JobSession.observe(event, nextUser?.id);

  if (nextUser) {
    const searchParams = new URLSearchParams(router.state.location.search);
    const redirectParam = searchParams.get("redirect");
    if (redirectParam) {
      pendingRedirectRef.current = redirectParam;
    }
  }
  onUserChange(nextUser);
}

type AuthSessionLifecycleState = {
  cancelled: boolean;
  eventSequence: number;
  hasPendingUnavailableBootstrap: boolean;
};

async function _runFencedInitialLookup(options: {
  lifecycleState: AuthSessionLifecycleState;
  lookupSequence: number;
  lookupRevision: number;
  onUserChange: (nextUser: SupabaseUser | undefined) => void;
}): Promise<void> {
  const { lifecycleState } = options;
  const generationBeforeLookup = LocationReadScope.getSessionGeneration();
  const result = await AuthClient.readSessionForAuth();
  if (
    lifecycleState.cancelled ||
    lifecycleState.eventSequence !== options.lookupSequence ||
    JobSession.isTransitioning() ||
    JobSession.getSnapshot().revision !== options.lookupRevision
  ) {
    return;
  }
  if (result.kind === "unavailable") {
    lifecycleState.hasPendingUnavailableBootstrap = true;
    JobSession.markRootBootstrapPending();
    return;
  }
  lifecycleState.hasPendingUnavailableBootstrap = false;
  const nextUser = result.session?.user ?? undefined;
  if (nextUser !== undefined) {
    AuthClient.resetManualSignOut();
  }
  // A read that started before the scope moved on must not restore it.
  if (LocationReadScope.getSessionGeneration() === generationBeforeLookup) {
    _notifyLocationScopeAuthChange({
      event: "INITIAL_SESSION",
      session: result.session,
    });
  }
  JobSession.observe("INITIAL_SESSION", nextUser?.id);
  options.onUserChange(nextUser);
}

function _createInitialSessionLookup(lookupState: {
  lifecycleState: AuthSessionLifecycleState;
  onUserChange: (nextUser: SupabaseUser | undefined) => void;
}): () => Promise<void> {
  let lookupInFlight:
    | { sequence: number; revision: number; promise: Promise<void> }
    | undefined;

  return (): Promise<void> => {
    if (lookupState.lifecycleState.cancelled || JobSession.isTransitioning()) {
      return Promise.resolve();
    }
    const lookupSequence = lookupState.lifecycleState.eventSequence;
    const lookupRevision = JobSession.getSnapshot().revision;
    if (
      lookupInFlight !== undefined &&
      lookupInFlight.sequence === lookupSequence &&
      lookupInFlight.revision === lookupRevision
    ) {
      return lookupInFlight.promise;
    }
    const promise = _runFencedInitialLookup({
      lifecycleState: lookupState.lifecycleState,
      onUserChange: lookupState.onUserChange,
      lookupSequence,
      lookupRevision,
    }).finally(() => {
      if (lookupInFlight?.promise === promise) {
        lookupInFlight = undefined;
      }
    });
    lookupInFlight = {
      sequence: lookupSequence,
      revision: lookupRevision,
      promise,
    };
    return promise;
  };
}

/** Records the host platform and rechecks location access on reconnect. */
function _attachLocationScopeHost(): () => void {
  // A desktop page that is still loading must not be recorded as web.
  LocationReadScope.recordPlatform(isDesktopHost() ? "desktop" : "web");
  const onOnline = () => {
    LocationReadScope.onReconnect();
  };
  globalThis.window?.addEventListener("online", onOnline);
  return () => {
    globalThis.window?.removeEventListener("online", onOnline);
  };
}

function _createAuthStateListener(
  options: AuthSessionOptions & {
    lifecycleState: AuthSessionLifecycleState;
    runInitialLookup: () => Promise<void>;
  },
): Parameters<typeof AuthClient.onAuthStateChange>[0] {
  const {
    lifecycleState,
    runInitialLookup,
    router,
    pendingRedirectRef,
    onUserChange,
  } = options;
  return (event, newSession) => {
    if (lifecycleState.cancelled) {
      return;
    }
    if (event === "INITIAL_SESSION" && newSession === null) {
      if (
        !lifecycleState.hasPendingUnavailableBootstrap &&
        JobSession.getSnapshot().state === "checking" &&
        !JobSession.isTransitioning()
      ) {
        void runInitialLookup();
      }
      return;
    }
    lifecycleState.hasPendingUnavailableBootstrap = false;
    lifecycleState.eventSequence += 1;
    _onAuthChangeEvent({
      event,
      newSession,
      router,
      pendingRedirectRef,
      onUserChange,
    });
  };
}

function _subscribeToAuthSession(options: AuthSessionOptions): () => void {
  const { router, pendingRedirectRef, onUserChange } = options;
  const lifecycleState: AuthSessionLifecycleState = {
    cancelled: false,
    eventSequence: 0,
    hasPendingUnavailableBootstrap: false,
  };

  const runInitialLookup = _createInitialSessionLookup({
    lifecycleState,
    onUserChange,
  });

  const detachRoot = JobSession.attachRoot({
    onBootstrapRetry: runInitialLookup,
  });

  const detachLocationScopeHost = _attachLocationScopeHost();

  // Subscribe before reading so no auth event can be missed or overwritten by
  // a slower initial session lookup.
  const subscription = AuthClient.onAuthStateChange(
    _createAuthStateListener({
      lifecycleState,
      runInitialLookup,
      router,
      pendingRedirectRef,
      onUserChange,
    }),
  );

  void runInitialLookup();

  return () => {
    lifecycleState.cancelled = true;
    detachLocationScopeHost();
    subscription.unsubscribe();
    detachRoot();
  };
}

function _syncRouterOnUserChange(options: {
  user: SupabaseUser | undefined;
  router: AnyRouter;
  hadUserRef: RefObject<boolean>;
  pendingRedirectRef: RefObject<string | null>;
}): void {
  const { user, router, hadUserRef, pendingRedirectRef } = options;
  if (user === undefined) {
    // Only invalidate on sign-out, not on the initial mount before
    // the session check has resolved (user starts as undefined)
    if (hadUserRef.current) {
      hadUserRef.current = false;
      router.invalidate();
    }
    return;
  }
  hadUserRef.current = true;

  // Invalidate workspace cache on sign-in so the incoming user always
  // gets fresh workspace data (prevents stale data from a prior user)
  AvaQueryClient.invalidateQueries({
    queryKey: [WorkspaceClient.getClientName()],
  });
  if (pendingRedirectRef.current) {
    const redirect = pendingRedirectRef.current;
    pendingRedirectRef.current = null;
    router.navigate({ to: redirect });
  }
  router.invalidate();
}

/**
 * Root auth hook called once from the application entry point. Subscribes to
 * platform auth state changes before reading the initial session, binds
 * identity to `JobSession` synchronously before updating React, and invalidates
 * or navigates the router on auth transitions.
 *
 * @returns The current user or undefined if the user is not authenticated.
 */
export function useAuth(router: AnyRouter): { user: User.T | undefined } {
  const [user, setUser] = useState<SupabaseUser | undefined>(undefined);
  const pendingRedirectRef = useRef<string | null>(null);
  const hadUserRef = useRef(false);
  const platformType = usePlatformInfo();
  const desktopHost = platformType === "desktop" || isDesktopHost();

  useEffect(() => {
    return _subscribeToAuthSession({
      router,
      pendingRedirectRef,
      onUserChange: setUser,
    });
  }, [router, desktopHost]);

  useEffect(() => {
    _syncRouterOnUserChange({ user, router, hadUserRef, pendingRedirectRef });
  }, [user, router]);

  if (user && hasDefinedProps(user, "email")) {
    return { user: user as User.T };
  }
  return { user: undefined };
}
