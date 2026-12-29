import { hasDefinedProps } from "@avandar/utils";
import { useEffect, useRef, useState } from "react";
import { isDesktopHost } from "$/platform/waitForPlatform/waitForPlatform";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { DataExplorerSessionKeys } from "@/views/DataExplorerApp/DataExplorerSessionKeys";
import type { User } from "$/models/User/User";
import type {
  AuthChangeEvent,
  Session as SupabaseSession,
  User as SupabaseUser,
} from "@supabase/supabase-js";
import type { AnyRouter } from "@tanstack/react-router";
import type { RefObject } from "react";

type AuthSessionOptions = {
  router: AnyRouter;
  pendingRedirectRef: RefObject<string | null>;
  onUserChange: (nextUser: SupabaseUser | undefined) => void;
};

type AuthChangeEventOptions = AuthSessionOptions & {
  event: AuthChangeEvent;
  newSession: SupabaseSession | null;
};

type InitialLookupState = {
  isCancelled: () => boolean;
  getEventSequence: () => number;
  onUserChange: (nextUser: SupabaseUser | undefined) => void;
};

function _useDesktopHostFlag(): boolean {
  const [desktopHost, setDesktopHost] = useState<boolean>(() => {
    return isDesktopHost();
  });

  useEffect(() => {
    if (desktopHost) {
      return;
    }
    if (isDesktopHost()) {
      setDesktopHost(true);
      return;
    }
    const observer = new MutationObserver(() => {
      if (isDesktopHost()) {
        setDesktopHost(true);
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-ava-platform"],
    });
    return () => {
      observer.disconnect();
    };
  }, [desktopHost]);

  return desktopHost;
}

function _onAuthChangeEvent(options: AuthChangeEventOptions): void {
  const { event, newSession, router, pendingRedirectRef, onUserChange } =
    options;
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

function _createInitialSessionLookup(
  lookupState: InitialLookupState,
): () => Promise<void> {
  let lookupInFlight: Promise<void> | undefined;

  return (): Promise<void> => {
    if (lookupState.isCancelled()) {
      return Promise.resolve();
    }
    if (lookupInFlight !== undefined) {
      return lookupInFlight;
    }
    const lookupSequence = lookupState.getEventSequence();
    const task = (async () => {
      const result = await AuthClient.readSessionForAuth();
      if (
        lookupState.isCancelled() ||
        lookupState.getEventSequence() !== lookupSequence
      ) {
        return;
      }
      if (result.kind === "unavailable") {
        JobSession.markRootBootstrapPending();
        return;
      }
      const nextUser = result.session?.user ?? undefined;
      JobSession.observe("INITIAL_SESSION", nextUser?.id);
      lookupState.onUserChange(nextUser);
    })().finally(() => {
      if (lookupInFlight === task) {
        lookupInFlight = undefined;
      }
    });
    lookupInFlight = task;
    return task;
  };
}

function _subscribeToAuthSession(options: AuthSessionOptions): () => void {
  const { router, pendingRedirectRef, onUserChange } = options;
  let cancelled = false;
  let eventSequence = 0;

  const runInitialLookup = _createInitialSessionLookup({
    isCancelled: () => {
      return cancelled;
    },
    getEventSequence: () => {
      return eventSequence;
    },
    onUserChange,
  });

  const detachRoot = JobSession.attachRoot({
    onBootstrapRetry: runInitialLookup,
  });

  // Subscribe before reading so no auth event can be missed or overwritten by
  // a slower initial session lookup.
  const subscription = AuthClient.onAuthStateChange((event, newSession) => {
    if (cancelled) {
      return;
    }
    eventSequence += 1;
    _onAuthChangeEvent({
      event,
      newSession,
      router,
      pendingRedirectRef,
      onUserChange,
    });
  });

  void runInitialLookup();

  return () => {
    cancelled = true;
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
  const desktopHost = _useDesktopHostFlag();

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
