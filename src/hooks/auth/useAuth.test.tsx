/**
 * Tests `useAuth` integration with `waitForPlatform` and `LocationReadScope`:
 * hooking auth callbacks before offline early returns, ignoring late initial
 * session reads, and handling reconnect and unready desktop timeouts.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { LocationReadScope } from "@/clients/qetl/QueryMediator/CatalogReads/LocationReadScope/LocationReadScope";
import { useAuth } from "@/hooks/auth/useAuth";
import { act, renderHook } from "@/test-utils";
import type { User } from "$/models/User/User";
import type { Platform } from "$/platform/types/Platform.types";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import type { AnyRouter } from "@tanstack/react-router";

const USER_A = "11111111-1111-4111-8111-111111111111" as User.Id;
const USER_B = "22222222-2222-4222-8222-222222222222" as User.Id;

const {
  getCurrentSessionMock,
  invalidateQueriesMock,
  isManuallySignedOutMock,
  onAuthStateChangeMock,
  waitForPlatformMock,
} = vi.hoisted(() => {
  return {
    getCurrentSessionMock: vi.fn(),
    invalidateQueriesMock: vi.fn(),
    isManuallySignedOutMock: vi.fn(),
    onAuthStateChangeMock: vi.fn(),
    waitForPlatformMock: vi.fn(),
  };
});

vi.mock("$/platform/waitForPlatform/waitForPlatform", () => {
  return { waitForPlatform: waitForPlatformMock };
});

vi.mock("@/clients/AuthClient/AuthClient", () => {
  return {
    AuthClient: {
      getCurrentSession: getCurrentSessionMock,
      onAuthStateChange: onAuthStateChangeMock,
      isManuallySignedOut: isManuallySignedOutMock,
    },
  };
});

vi.mock("@/config/AvaQueryClient", () => {
  return {
    AvaQueryClient: {
      invalidateQueries: invalidateQueriesMock,
      cancelQueries: vi.fn(async () => {}),
      removeQueries: vi.fn(),
      getQueryCache: () => {
        return {
          findAll: () => {
            return [];
          },
          find: () => {
            return undefined;
          },
          remove: vi.fn(),
        };
      },
    },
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

function _createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function _makeRouter(): AnyRouter {
  return createPartialDoubleForTest<AnyRouter>({
    state: createPartialDoubleForTest<AnyRouter["state"]>({
      location: createPartialDoubleForTest<AnyRouter["state"]["location"]>({
        search: "",
      }),
    }),
    invalidate: vi.fn(),
    navigate: vi.fn(),
  });
}

function _toBase64Url(value: unknown): string {
  return btoa(JSON.stringify(value))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function _makeJwtAccessToken(sessionId: string): string {
  const header = _toBase64Url({ alg: "HS256", typ: "JWT" });
  const payload = _toBase64Url({ sub: USER_A, session_id: sessionId });
  return `${header}.${payload}.sig`;
}

function _makeSession(
  options: Readonly<{
    userId: User.Id;
    accessToken?: string;
    refreshToken?: string;
  }>,
): Session {
  return {
    access_token: options.accessToken ?? "token",
    refresh_token: options.refreshToken ?? "refresh",
    expires_in: 3600,
    token_type: "bearer",
    user: {
      id: options.userId,
      email: `${options.userId}@example.com`,
      app_metadata: {},
      user_metadata: {},
      aud: "authenticated",
      created_at: "",
    },
  } as Session;
}

function _renderUseAuth() {
  const router = _makeRouter();
  return renderHook(() => {
    return useAuth(router);
  });
}

async function _flushMicrotasks(): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function _settleAndFlush(settle: () => void): Promise<void> {
  await act(async () => {
    settle();
    await Promise.resolve();
    await Promise.resolve();
  });
}

let authCallback:
  | ((event: AuthChangeEvent, session: Session | null) => void)
  | undefined;
let originalOnLineDescriptor: PropertyDescriptor | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  LocationReadScope.resetForTest();
  authCallback = undefined;
  originalOnLineDescriptor = Object.getOwnPropertyDescriptor(
    window.navigator,
    "onLine",
  );
  Object.defineProperty(window.navigator, "onLine", {
    configurable: true,
    value: true,
  });
  waitForPlatformMock.mockResolvedValue("web" as Platform);
  isManuallySignedOutMock.mockReturnValue(false);
  getCurrentSessionMock.mockResolvedValue(_makeSession({ userId: USER_A }));
  onAuthStateChangeMock.mockImplementation(
    (cb: (event: AuthChangeEvent, session: Session | null) => void) => {
      authCallback = cb;
      return { id: "sub-1", callback: cb, unsubscribe: vi.fn() };
    },
  );
});

afterEach(() => {
  LocationReadScope.resetForTest();
  if (originalOnLineDescriptor) {
    Object.defineProperty(window.navigator, "onLine", originalOnLineDescriptor);
  }
});

describe("useAuth LocationReadScope integration", () => {
  it("notifies LocationReadScope on offline SIGNED_OUT before the UI-only offline early return", async () => {
    const onAuthChangeSpy = vi.spyOn(LocationReadScope, "onAuthChange");
    const { result, unmount } = _renderUseAuth();

    await _flushMicrotasks();
    expect(result.current.user?.id).toBe(USER_A);

    Object.defineProperty(window.navigator, "onLine", {
      configurable: true,
      value: false,
    });
    isManuallySignedOutMock.mockReturnValue(false);

    act(() => {
      authCallback?.("SIGNED_OUT", null);
    });

    // UI keeps the offline user, yet LocationReadScope still received
    // SIGNED_OUT.
    expect(result.current.user?.id).toBe(USER_A);
    expect(onAuthChangeSpy).toHaveBeenCalledWith("SIGNED_OUT", undefined);
    unmount();
  });

  it("ignores a late initial getCurrentSession result after a newer auth event", async () => {
    const initialSession = _createDeferred<Session | undefined>();
    getCurrentSessionMock.mockReturnValueOnce(initialSession.promise);
    const { result, unmount } = _renderUseAuth();

    await _flushMicrotasks();
    expect(authCallback).toBeDefined();

    // Newer auth event switches to USER_B while initial session is still
    // pending.
    act(() => {
      authCallback?.("SIGNED_IN", _makeSession({ userId: USER_B }));
    });
    expect(result.current.user?.id).toBe(USER_B);

    // Late initial session for USER_A resolves and must be ignored.
    await _settleAndFlush(() => {
      initialSession.resolve(_makeSession({ userId: USER_A }));
    });
    expect(result.current.user?.id).toBe(USER_B);
    expect(LocationReadScope.getAuthenticatedUserId()).toBe(USER_B);
    unmount();
  });

  it("ignores a late initial getCurrentSession rejection after a newer auth event", async () => {
    const initialSession = _createDeferred<Session | undefined>();
    getCurrentSessionMock.mockReturnValueOnce(initialSession.promise);
    const { result, unmount } = _renderUseAuth();

    await _flushMicrotasks();
    expect(authCallback).toBeDefined();

    act(() => {
      authCallback?.("SIGNED_IN", _makeSession({ userId: USER_B }));
    });
    expect(result.current.user?.id).toBe(USER_B);
    const genAfterSignIn = LocationReadScope.getSessionGeneration();

    // Late initial getCurrentSession rejection must not sign out USER_B.
    await _settleAndFlush(() => {
      initialSession.reject(new Error("transient session lookup failure"));
    });
    expect(result.current.user?.id).toBe(USER_B);
    expect(LocationReadScope.getAuthenticatedUserId()).toBe(USER_B);
    expect(LocationReadScope.isSignedOut()).toBe(false);
    expect(LocationReadScope.getSessionGeneration()).toBe(genAfterSignIn);
    unmount();
  });

  it("waits for platform readiness before subscribing or reading auth and revokes scope on readiness timeout", async () => {
    const platformDeferred = _createDeferred<Platform>();
    waitForPlatformMock.mockReturnValueOnce(platformDeferred.promise);
    const onAuthChangeSpy = vi.spyOn(LocationReadScope, "onAuthChange");
    const { unmount } = _renderUseAuth();

    await _flushMicrotasks();
    expect(onAuthStateChangeMock).not.toHaveBeenCalled();
    expect(getCurrentSessionMock).not.toHaveBeenCalled();

    await _settleAndFlush(() => {
      platformDeferred.reject(new Error("desktop platform timeout"));
    });
    expect(onAuthStateChangeMock).not.toHaveBeenCalled();
    expect(getCurrentSessionMock).not.toHaveBeenCalled();
    expect(onAuthChangeSpy).toHaveBeenCalledWith("SIGNED_OUT", undefined);
    unmount();
  });

  it("notifies LocationReadScope on browser online reconnect", async () => {
    const onReconnectSpy = vi.spyOn(LocationReadScope, "onReconnect");
    const { unmount } = _renderUseAuth();

    await _flushMicrotasks();
    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    expect(onReconnectSpy).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("does not abort initial desktop session loading if a browser online event fires before any user is authenticated", async () => {
    const initialSession = _createDeferred<Session | undefined>();
    waitForPlatformMock.mockResolvedValueOnce("desktop");
    getCurrentSessionMock.mockReturnValueOnce(initialSession.promise);
    const { result, unmount } = _renderUseAuth();

    await _flushMicrotasks();
    expect(getCurrentSessionMock).toHaveBeenCalledTimes(1);

    // Browser online event fires while desktop initial session is in flight.
    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    await _settleAndFlush(() => {
      initialSession.resolve(_makeSession({ userId: USER_A }));
    });

    expect(result.current.user?.id).toBe(USER_A);
    expect(LocationReadScope.getAuthenticatedUserId()).toBe(USER_A);
    unmount();
  });

  it("extracts JWT session_id to preserve same-session events and advance generation on session_id change", async () => {
    const onAuthChangeSpy = vi.spyOn(LocationReadScope, "onAuthChange");
    const sess1 = _makeJwtAccessToken("jwt-sess-1");
    getCurrentSessionMock.mockResolvedValueOnce(
      _makeSession({ userId: USER_A, accessToken: sess1 }),
    );
    const { unmount } = _renderUseAuth();

    await _flushMicrotasks();
    const genAfterInit = LocationReadScope.getSessionGeneration();
    expect(onAuthChangeSpy).toHaveBeenCalledWith("INITIAL_SESSION", USER_A, {
      sessionId: "jwt-sess-1",
    });

    act(() => {
      authCallback?.(
        "SIGNED_IN",
        _makeSession({ userId: USER_A, accessToken: sess1 }),
      );
      authCallback?.(
        "TOKEN_REFRESHED",
        _makeSession({
          userId: USER_A,
          accessToken: sess1,
          refreshToken: "rotated-refresh",
        }),
      );
    });
    expect(LocationReadScope.getSessionGeneration()).toBe(genAfterInit);

    // Genuine same-user re-authentication yields a new JWT session_id.
    const sess2 = _makeJwtAccessToken("jwt-sess-2");
    act(() => {
      authCallback?.(
        "TOKEN_REFRESHED",
        _makeSession({ userId: USER_A, accessToken: sess2 }),
      );
    });
    expect(LocationReadScope.getSessionGeneration()).toBeGreaterThan(
      genAfterInit,
    );
    unmount();
  });

  it("never triggers false session replacement when opaque tokens rotate on TOKEN_REFRESHED", async () => {
    getCurrentSessionMock.mockResolvedValueOnce(
      _makeSession({
        userId: USER_A,
        accessToken: "opaque-access-1",
        refreshToken: "opaque-refresh-1",
      }),
    );
    const { unmount } = _renderUseAuth();

    await _flushMicrotasks();
    const genAfterInit = LocationReadScope.getSessionGeneration();

    act(() => {
      authCallback?.(
        "TOKEN_REFRESHED",
        _makeSession({
          userId: USER_A,
          accessToken: "opaque-access-2",
          refreshToken: "opaque-refresh-2",
        }),
      );
    });
    expect(LocationReadScope.getSessionGeneration()).toBe(genAfterInit);
    unmount();
  });
});
