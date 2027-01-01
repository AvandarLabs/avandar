/** Tests how `useAuth` wires auth events into `LocationReadScope`. */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import {
  BINDING_KEY_A,
  createDeferred,
  DATASET_A,
  USER_A,
  USER_B,
  WORKSPACE_ID,
} from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/__tests__/LocationReadScope.fixtures";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { useAuth } from "@/hooks/auth/useAuth";
import { act, renderHook } from "@/test-utils";
import type { AuthSessionReadResult } from "@/clients/AuthClient/authClientHelpers/authClientHelpers";
import type { User } from "$/models/User/User";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import type { AnyRouter } from "@tanstack/react-router";

const {
  isDesktopHostMock,
  isDesktopMock,
  isManuallySignedOutMock,
  onAuthStateChangeMock,
  readSessionForAuthMock,
} = vi.hoisted(() => {
  return {
    isDesktopHostMock: vi.fn(),
    isDesktopMock: vi.fn(),
    isManuallySignedOutMock: vi.fn(),
    onAuthStateChangeMock: vi.fn(),
    readSessionForAuthMock: vi.fn(),
  };
});

vi.mock("$/platform/isDesktop", () => {
  return { isDesktop: isDesktopMock };
});
vi.mock("$/platform/waitForPlatform/waitForPlatform", () => {
  return {
    isDesktopHost: isDesktopHostMock,
    waitForPlatform: async () => {
      return "web";
    },
  };
});
vi.mock("@/clients/AuthClient/AuthClient", () => {
  return {
    AuthClient: {
      readSessionForAuth: readSessionForAuthMock,
      onAuthStateChange: onAuthStateChangeMock,
      isManuallySignedOut: isManuallySignedOutMock,
      resetManualSignOut: vi.fn(),
    },
  };
});
vi.mock("@/config/AvaQueryClient", async () => {
  const { QueryClient: TanstackQueryClient } =
    await import("@tanstack/react-query");
  return {
    AvaQueryClient: new TanstackQueryClient({
      defaultOptions: { queries: { retry: false } },
    }),
  };
});
vi.mock("@/clients/WorkspaceClient", () => {
  return {
    WorkspaceClient: {
      getClientName: () => {
        return "WorkspaceClient";
      },
    },
  };
});

function _toBase64Url(value: unknown): string {
  return btoa(JSON.stringify(value))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function _makeSession(
  options: Readonly<{
    userId: User.Id;
    accessToken?: string;
    refreshToken?: string;
  }>,
): Session {
  const { userId, accessToken = "token", refreshToken = "refresh" } = options;
  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_in: 3600,
    token_type: "bearer",
    user: {
      id: userId,
      email: `${userId}@example.com`,
      app_metadata: {},
      user_metadata: {},
      aud: "authenticated",
      created_at: "",
    },
  } as Session;
}

function _makeJwtSession(sessionId: string): Session {
  const header = _toBase64Url({ alg: "HS256", typ: "JWT" });
  const payload = _toBase64Url({ sub: USER_A, session_id: sessionId });
  const accessToken = `${header}.${payload}.sig`;
  return _makeSession({ userId: USER_A, accessToken });
}

const SESSION_A = _makeSession({ userId: USER_A });
const SESSION_B = _makeSession({ userId: USER_B });

function _knownSession(session: Session): AuthSessionReadResult {
  return { kind: "known", session };
}

function _setOnline(value: boolean): void {
  Object.defineProperty(window.navigator, "onLine", {
    configurable: true,
    value,
  });
}

async function _settleAndFlush(settle?: () => void): Promise<void> {
  await act(async () => {
    settle?.();
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function _mountUseAuth() {
  const router = createPartialDoubleForTest<AnyRouter>({
    state: createPartialDoubleForTest<AnyRouter["state"]>({
      location: createPartialDoubleForTest<AnyRouter["state"]["location"]>({
        search: "",
      }),
    }),
    invalidate: vi.fn(),
    navigate: vi.fn(),
  });
  const hook = renderHook(() => {
    return useAuth(router);
  });
  await _settleAndFlush();
  return hook;
}

async function _mountWithPendingInitialSession() {
  const initialSession = createDeferred<AuthSessionReadResult>();
  readSessionForAuthMock.mockReturnValueOnce(initialSession.promise);
  const hook = await _mountUseAuth();
  return { initialSession, ...hook };
}

type AuthCallback = (event: AuthChangeEvent, session: Session | null) => void;

let authCallback: AuthCallback | undefined;
let originalOnLineDescriptor: PropertyDescriptor | undefined;

function _emitAuth(
  options: Readonly<{ event: AuthChangeEvent; session: Session | null }>,
): void {
  act(() => {
    authCallback?.(options.event, options.session);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  AvaQueryClient.clear();
  LocationReadScope.resetForTest();
  authCallback = undefined;
  originalOnLineDescriptor = Object.getOwnPropertyDescriptor(
    window.navigator,
    "onLine",
  );
  _setOnline(true);
  JobSession.__resetForTests();
  JobSession.__configureForTests({
    waitForPlatform: async () => {
      return "web";
    },
    readWebSession: async () => {
      return {
        kind: "session",
        userId: USER_A,
        expiresAt: Date.now() + 600_000,
      };
    },
  });
  isDesktopHostMock.mockReturnValue(false);
  isDesktopMock.mockReturnValue(false);
  isManuallySignedOutMock.mockReturnValue(false);
  readSessionForAuthMock.mockResolvedValue(_knownSession(SESSION_A));
  onAuthStateChangeMock.mockImplementation((cb: AuthCallback) => {
    authCallback = cb;
    return { id: "sub-1", callback: cb, unsubscribe: vi.fn() };
  });
});

afterEach(() => {
  JobSession.__resetForTests();
  LocationReadScope.resetForTest();
  AvaQueryClient.clear();
  if (originalOnLineDescriptor) {
    Object.defineProperty(window.navigator, "onLine", originalOnLineDescriptor);
  }
});

describe("useAuth LocationReadScope integration", () => {
  it("notifies LocationReadScope on offline SIGNED_OUT before the UI-only offline early return", async () => {
    const onAuthChangeSpy = vi.spyOn(LocationReadScope, "onAuthChange");
    const { result, unmount } = await _mountUseAuth();
    expect(result.current.user?.id).toBe(USER_A);
    _setOnline(false);
    isManuallySignedOutMock.mockReturnValue(false);
    _emitAuth({ event: "SIGNED_OUT", session: null });
    expect(result.current.user?.id).toBe(USER_A);
    expect(onAuthChangeSpy).toHaveBeenCalledWith("SIGNED_OUT", undefined);
    unmount();
  });

  it("ignores a late initial session result after a newer auth event", async () => {
    const { initialSession, result, unmount } =
      await _mountWithPendingInitialSession();
    expect(authCallback).toBeDefined();
    _emitAuth({ event: "SIGNED_IN", session: SESSION_B });
    expect(result.current.user?.id).toBe(USER_B);
    await _settleAndFlush(() => {
      initialSession.resolve(_knownSession(SESSION_A));
    });
    expect(result.current.user?.id).toBe(USER_B);
    expect(LocationReadScope.getAuthenticatedUserId()).toBe(USER_B);
    unmount();
  });

  it("ignores a late unavailable initial lookup after a newer auth event", async () => {
    const { initialSession, result, unmount } =
      await _mountWithPendingInitialSession();
    expect(authCallback).toBeDefined();
    _emitAuth({ event: "SIGNED_IN", session: SESSION_B });
    expect(result.current.user?.id).toBe(USER_B);
    const genAfterSignIn = LocationReadScope.getSessionGeneration();
    await _settleAndFlush(() => {
      initialSession.resolve({ kind: "unavailable" });
    });
    expect(result.current.user?.id).toBe(USER_B);
    expect(LocationReadScope.getAuthenticatedUserId()).toBe(USER_B);
    expect(LocationReadScope.isSignedOut()).toBe(false);
    expect(LocationReadScope.getSessionGeneration()).toBe(genAfterSignIn);
    unmount();
  });

  it("subscribes at once on a loading desktop host and publishes no sign-out while the lookup is pending or unavailable", async () => {
    isDesktopHostMock.mockReturnValue(true);
    const recordPlatformSpy = vi.spyOn(LocationReadScope, "recordPlatform");
    const onAuthChangeSpy = vi.spyOn(LocationReadScope, "onAuthChange");
    const { initialSession, result, unmount } =
      await _mountWithPendingInitialSession();
    expect(recordPlatformSpy).toHaveBeenCalledWith("desktop");
    expect(onAuthStateChangeMock).toHaveBeenCalledTimes(1);
    _emitAuth({ event: "INITIAL_SESSION", session: null });
    expect(onAuthChangeSpy).not.toHaveBeenCalled();
    await _settleAndFlush(() => {
      initialSession.resolve({ kind: "unavailable" });
    });
    expect(onAuthChangeSpy).not.toHaveBeenCalled();
    expect(result.current.user).toBeUndefined();
    expect(LocationReadScope.getAuthenticatedUserId()).toBeUndefined();
    unmount();
  });

  it("refuses a location read when the desktop platform never becomes ready", async () => {
    isDesktopHostMock.mockReturnValue(true);
    readSessionForAuthMock.mockResolvedValue({ kind: "unavailable" });
    const assertMembershipFn = vi.fn();
    const { unmount } = await _mountUseAuth();

    await expect(
      LocationReadScope.authorizeDatasetRead({
        workspaceId: WORKSPACE_ID,
        datasetId: DATASET_A,
        waitForPlatformFn: async () => {
          throw new Error("desktop platform timeout");
        },
        assertMembershipFn,
      }),
    ).rejects.toThrow("desktop platform timeout");

    expect(assertMembershipFn).not.toHaveBeenCalled();
    expect(LocationReadScope.getAuthenticatedUserId()).toBeUndefined();
    unmount();
  });

  it("notifies LocationReadScope on browser online reconnect", async () => {
    const onReconnectSpy = vi.spyOn(LocationReadScope, "onReconnect");
    const { unmount } = await _mountUseAuth();
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(onReconnectSpy).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("does not abort initial desktop session loading if a browser online event fires before any user is authenticated", async () => {
    isDesktopHostMock.mockReturnValue(true);
    const { initialSession, result, unmount } =
      await _mountWithPendingInitialSession();
    expect(readSessionForAuthMock).toHaveBeenCalledTimes(1);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    await _settleAndFlush(() => {
      initialSession.resolve(_knownSession(SESSION_A));
    });
    expect(result.current.user?.id).toBe(USER_A);
    expect(LocationReadScope.getAuthenticatedUserId()).toBe(USER_A);
    unmount();
  });

  it("extracts JWT session_id to preserve same-session events and advance generation on session_id change", async () => {
    const onAuthChangeSpy = vi.spyOn(LocationReadScope, "onAuthChange");
    const jwtSess1 = _makeJwtSession("jwt-sess-1");
    readSessionForAuthMock.mockResolvedValueOnce(_knownSession(jwtSess1));
    const { unmount } = await _mountUseAuth();
    const genAfterInit = LocationReadScope.getSessionGeneration();
    expect(onAuthChangeSpy).toHaveBeenCalledWith("INITIAL_SESSION", USER_A, {
      sessionId: "jwt-sess-1",
    });

    _emitAuth({ event: "SIGNED_IN", session: jwtSess1 });
    _emitAuth({
      event: "TOKEN_REFRESHED",
      session: { ...jwtSess1, refresh_token: "rotated-refresh" },
    });
    expect(LocationReadScope.getSessionGeneration()).toBe(genAfterInit);

    _emitAuth({
      event: "TOKEN_REFRESHED",
      session: _makeJwtSession("jwt-sess-2"),
    });
    expect(LocationReadScope.getSessionGeneration()).toBeGreaterThan(
      genAfterInit,
    );
    unmount();
  });

  it("never triggers false session replacement when opaque tokens rotate on TOKEN_REFRESHED", async () => {
    const onAuthChangeSpy = vi.spyOn(LocationReadScope, "onAuthChange");
    const { unmount } = await _mountUseAuth();
    const genAfterInit = LocationReadScope.getSessionGeneration();
    const rotated = _makeSession({
      userId: USER_A,
      accessToken: "a2",
      refreshToken: "r2",
    });
    _emitAuth({ event: "TOKEN_REFRESHED", session: rotated });
    expect(onAuthChangeSpy.mock.lastCall).toEqual([
      "TOKEN_REFRESHED",
      USER_A,
      { mirrorRefreshed: false },
    ]);
    isDesktopMock.mockReturnValue(true);
    _emitAuth({ event: "TOKEN_REFRESHED", session: rotated });
    expect(onAuthChangeSpy.mock.lastCall).toEqual([
      "TOKEN_REFRESHED",
      USER_A,
      { mirrorRefreshed: true },
    ]);
    expect(LocationReadScope.getSessionGeneration()).toBe(genAfterInit);
    unmount();
  });

  it("delivers one same-session refresh to both the job session and the location scope", async () => {
    const { unmount } = await _mountUseAuth();
    const observeSpy = vi.spyOn(JobSession, "observe");
    const onAuthChangeSpy = vi.spyOn(LocationReadScope, "onAuthChange");
    _emitAuth({ event: "TOKEN_REFRESHED", session: SESSION_A });
    expect(observeSpy.mock.calls).toEqual([["TOKEN_REFRESHED", USER_A]]);
    expect(onAuthChangeSpy.mock.calls).toEqual([
      ["TOKEN_REFRESHED", USER_A, { mirrorRefreshed: false }],
    ]);
    unmount();
  });

  it("passes mirrorRefreshed true to LocationReadScope on desktop TOKEN_REFRESHED and false on web TOKEN_REFRESHED", async () => {
    const dropTableMock = vi.fn(async () => {});
    const onAuthChangeSpy = vi.spyOn(LocationReadScope, "onAuthChange");
    const jwtSess1 = _makeJwtSession("jwt-sess-1");
    LocationReadScope.setDependenciesForTest({
      queryClient: AvaQueryClient,
      duckDbClient: { dropTableViewAndFile: dropTableMock },
    });
    readSessionForAuthMock.mockResolvedValueOnce(_knownSession(jwtSess1));
    const { unmount } = await _mountUseAuth();
    const ticket = LocationReadScope.capture({
      userId: USER_A,
      workspaceId: WORKSPACE_ID,
      datasetId: DATASET_A,
    });
    AvaQueryClient.setQueryData(BINDING_KEY_A, { id: "b" });
    const query = AvaQueryClient.getQueryCache().find({
      queryKey: BINDING_KEY_A,
    });
    if (query === undefined) {
      throw new Error("Expected binding query in cache");
    }
    LocationReadScope.recordQueryScope({ query, ticket });
    LocationReadScope.trackJoinedDataset({ datasetId: DATASET_A, ticket });

    // Web TOKEN_REFRESHED passes mirrorRefreshed: false and preserves caches.
    _emitAuth({ event: "TOKEN_REFRESHED", session: jwtSess1 });
    expect(onAuthChangeSpy.mock.lastCall).toEqual([
      "TOKEN_REFRESHED",
      USER_A,
      { sessionId: "jwt-sess-1", mirrorRefreshed: false },
    ]);
    expect(AvaQueryClient.getQueryData(BINDING_KEY_A)).toEqual({ id: "b" });
    expect(LocationReadScope.getQueryScope(query)).toBeDefined();
    expect(dropTableMock).not.toHaveBeenCalled();
    // Ticket stays current across web TOKEN_REFRESHED.
    expect(LocationReadScope.isCurrent(ticket)).toBe(true);

    // Desktop TOKEN_REFRESHED passes mirrorRefreshed: true, retires tracked
    // joined datasets, and clears proofs without advancing sessionGeneration.
    isDesktopMock.mockReturnValue(true);
    const genBeforeDesktop = LocationReadScope.getSessionGeneration();
    _emitAuth({ event: "TOKEN_REFRESHED", session: jwtSess1 });
    await LocationReadScope.flushPendingCleanups();
    expect(onAuthChangeSpy.mock.lastCall).toEqual([
      "TOKEN_REFRESHED",
      USER_A,
      { sessionId: "jwt-sess-1", mirrorRefreshed: true },
    ]);
    expect(LocationReadScope.getSessionGeneration()).toBe(genBeforeDesktop);
    expect(LocationReadScope.isCurrent(ticket)).toBe(false);
    expect(AvaQueryClient.getQueryData(BINDING_KEY_A)).toBeUndefined();
    expect(LocationReadScope.getQueryScope(query)).toBeUndefined();
    expect(dropTableMock).toHaveBeenCalledTimes(1);
    unmount();
  });
});
