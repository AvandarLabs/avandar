import { hasDefinedProps } from "@avandar/utils";
import { useEffect, useRef, useState } from "react";
import { isDesktop } from "$/platform/isDesktop";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { DataExplorerSessionKeys } from "@/views/DataExplorerApp/DataExplorerSessionKeys";
import type { User } from "$/models/User/User";
import type {
  AuthChangeEvent,
  Session,
  Subscription,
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
    session: Session | null | undefined;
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
    session: Session | null | undefined;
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

function _createAuthStateChangeHandler(options: {
  router: AnyRouter;
  pendingRedirectRef: RefObject<string | null>;
  onUserChange: (nextUser: SupabaseUser | undefined) => void;
  markAuthEventObserved: () => void;
}): (event: AuthChangeEvent, newSession: Session | null) => void {
  const { router, pendingRedirectRef, onUserChange, markAuthEventObserved } =
    options;
  return (event, newSession) => {
    markAuthEventObserved();
    // Notify LocationReadScope before any UI-only offline early return so
    // revoked scopes and caches clear synchronously on every auth transition.
    _notifyLocationScopeAuthChange({ event, session: newSession });

    if (event === "SIGNED_OUT") {
      if (!AuthClient.isManuallySignedOut() && !navigator.onLine) {
        return;
      }
      // Clear the guard so the AI panel auto-opens again on next login
      sessionStorage.removeItem(DataExplorerSessionKeys.aiPanelAutoOpened);
    }

    if (newSession?.user) {
      const searchParams = new URLSearchParams(router.state.location.search);
      const redirectParam = searchParams.get("redirect");
      if (redirectParam) {
        pendingRedirectRef.current = redirectParam;
      }
    }
    onUserChange(newSession?.user ?? undefined);
  };
}

async function _loadInitialSession(options: {
  generationBeforePlatform: number;
  isStale: () => boolean;
  onUserChange: (nextUser: SupabaseUser | undefined) => void;
}): Promise<void> {
  if (
    options.isStale() ||
    LocationReadScope.getSessionGeneration() !==
      options.generationBeforePlatform
  ) {
    return;
  }
  const generationBeforeSession = LocationReadScope.getSessionGeneration();
  const currentSession = await AuthClient.getCurrentSession();
  // Guard against unmount, a newer auth event, or a generation advance while
  // platform readiness or the initial session lookup was in flight.
  if (
    options.isStale() ||
    LocationReadScope.getSessionGeneration() !==
      options.generationBeforePlatform ||
    LocationReadScope.getSessionGeneration() !== generationBeforeSession
  ) {
    return;
  }
  _notifyLocationScopeAuthChange({
    event: "INITIAL_SESSION",
    session: currentSession,
  });
  options.onUserChange(currentSession?.user ?? undefined);
}

type StartAuthSubscriptionOptions = {
  onAuthChange: (event: AuthChangeEvent, newSession: Session | null) => void;
  onUserChange: (nextUser: SupabaseUser | undefined) => void;
  isCancelled: () => boolean;
  hasObservedAuthEvent: () => boolean;
  setSubscription: (sub: Subscription) => void;
};

function _startAuthSubscription(options: StartAuthSubscriptionOptions): void {
  const initializeAuth = async (): Promise<void> => {
    const generationBeforePlatform = LocationReadScope.getSessionGeneration();
    const platform = await waitForPlatform();
    if (options.isCancelled()) {
      return;
    }
    LocationReadScope.recordPlatform(platform);
    options.setSubscription(AuthClient.onAuthStateChange(options.onAuthChange));
    await _loadInitialSession({
      generationBeforePlatform,
      isStale: () => {
        return options.isCancelled() || options.hasObservedAuthEvent();
      },
      onUserChange: options.onUserChange,
    });
  };
  void initializeAuth().catch(() => {
    if (!options.isCancelled() && !options.hasObservedAuthEvent()) {
      LocationReadScope.onAuthChange("SIGNED_OUT", undefined);
      options.onUserChange(undefined);
    }
  });
}

function _subscribeToAuthSession(options: {
  router: AnyRouter;
  pendingRedirectRef: RefObject<string | null>;
  onUserChange: (nextUser: SupabaseUser | undefined) => void;
}): () => void {
  const { router, pendingRedirectRef, onUserChange } = options;
  let cancelled = false;
  let hasObservedAuthEvent = false;
  let subscription: Subscription | undefined;
  const onOnline = () => {
    LocationReadScope.onReconnect();
  };
  globalThis.window?.addEventListener("online", onOnline);
  const onAuthChange = _createAuthStateChangeHandler({
    router,
    pendingRedirectRef,
    onUserChange,
    markAuthEventObserved: () => {
      hasObservedAuthEvent = true;
    },
  });
  _startAuthSubscription({
    onAuthChange,
    onUserChange,
    isCancelled: () => {
      return cancelled;
    },
    hasObservedAuthEvent: () => {
      return hasObservedAuthEvent;
    },
    setSubscription: (sub) => {
      subscription = sub;
    },
  });
  return () => {
    cancelled = true;
    globalThis.window?.removeEventListener("online", onOnline);
    subscription?.unsubscribe();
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
 * This function should be called from the root component of the app.
 * It will return the current user and subscribes to auth state changes.
 * If the auth state changes, it invalidates the router and recomputes
 * the routes so that the appropriate page can load.
 *
 * @returns The current user or undefined if the user is not authenticated
 *
 * TODO(jpsyx): rename this to `useRootAuth` and then create a separate
 * `useUser` that uses RootRoute.useRouteContext().user instead.
 * `useRootAuth` should be used no where else other than in main.tsx.
 */
export function useAuth(router: AnyRouter): { user: User.T | undefined } {
  const [user, setUser] = useState<SupabaseUser | undefined>(undefined);
  const pendingRedirectRef = useRef<string | null>(null);
  const hadUserRef = useRef(false);

  useEffect(() => {
    return _subscribeToAuthSession({
      router,
      pendingRedirectRef,
      onUserChange: setUser,
    });
  }, [router]);

  useEffect(() => {
    _syncRouterOnUserChange({ user, router, hadUserRef, pendingRedirectRef });
  }, [user, router]);

  if (user && hasDefinedProps(user, "email")) {
    return { user: user as User.T };
  }
  return { user: undefined };
}
