import { hasDefinedProps } from "@avandar/utils";
import { useEffect, useRef, useState } from "react";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { LocalRecordQueries } from "@/clients/localRecords/LocalRecordQueries";
import { SignedInPerson } from "@/clients/localRecords/SignedInPerson";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { forgetProfilesOfOthers } from "@/hooks/auth/forgetProfilesOfOthers";
import { DataExplorerSessionKeys } from "@/views/DataExplorerApp/DataExplorerSessionKeys";
import type { User } from "$/models/User/User";
import type { User as SupabaseUser } from "@supabase/supabase-js";
import type { AnyRouter } from "@tanstack/react-router";
import type { RefObject } from "react";

function _subscribeToAuthSession(options: {
  router: AnyRouter;
  pendingRedirectRef: RefObject<string | null>;
  onUserChange: (nextUser: SupabaseUser | undefined) => void;
}): () => void {
  const { router, pendingRedirectRef, onUserChange } = options;
  let cancelled = false;
  const loadSession = async () => {
    const currentSession = await AuthClient.getCurrentSession();
    // Guard against a stale write if the effect re-ran (or unmounted)
    // while the session lookup was in flight.
    if (!cancelled) {
      onUserChange(currentSession?.user ?? undefined);
    }
  };
  loadSession();

  const subscription = AuthClient.onAuthStateChange((event, newSession) => {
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
  });

  return () => {
    cancelled = true;
    subscription.unsubscribe();
  };
}

/**
 * Opens the records on this computer for the user the app is about to show.
 * When that is a different person, the cached answers of local records and
 * profiles are loaded anew.
 */
function _switchToPerson(nextUser: SupabaseUser | undefined): void {
  const isSomebodyElse = SignedInPerson.setId(
    nextUser?.id as User.Id | undefined,
  );
  if (isSomebodyElse) {
    LocalRecordQueries.forgetAll();
    forgetProfilesOfOthers();
  }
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
      onUserChange: (nextUser) => {
        _switchToPerson(nextUser);
        setUser(nextUser);
      },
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
