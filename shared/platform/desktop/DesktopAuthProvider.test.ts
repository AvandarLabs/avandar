/**
 * Tests `DesktopAuthProvider` IPC propagation for sign-in, sign-out,
 * committed `auth.refreshIfNeeded` transitions, concurrent transition guards,
 * and refresh coalescing without mutating main-process session storage.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DesktopAuthProvider } from "$/platform/desktop/DesktopAuthProvider.ts";
import { __setIpcBridgeForTests } from "$/platform/ipc/client.ts";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts.ts";
import type { IpcBridge } from "$/platform/ipc/client.ts";
import type {
  AuthChangeReason,
  Session,
} from "$/platform/types/AuthProvider.types.ts";

const COMMITTED_SESSION: Session = {
  userId: "11111111-1111-4111-8111-111111111111",
  email: "desktop@avandarlabs.com",
  accessToken: "fresh-access-token",
  accessTokenExpiresAt: 1_900_000_000_000,
  mode: "online",
};

const SECOND_USER_SESSION: Session = {
  userId: "22222222-2222-4222-8222-222222222222",
  email: "second@avandarlabs.com",
  accessToken: "second-access-token",
  accessTokenExpiresAt: 1_900_000_000_000,
  mode: "online",
};

type FakeIpcHandlers = Readonly<Record<string, (payload: unknown) => unknown>>;

type RecordedAuthEvent = Readonly<{
  session: Session | undefined;
  reason: AuthChangeReason | undefined;
}>;

const activeUnsubscribes: Array<() => void> = [];

function _subscribeForTest(
  listener: (session: Session | undefined, reason?: AuthChangeReason) => void,
): void {
  activeUnsubscribes.push(DesktopAuthProvider.onAuthChange(listener));
}

function _recordAuthEvents(): RecordedAuthEvent[] {
  const events: RecordedAuthEvent[] = [];
  _subscribeForTest((session, reason) => {
    events.push({ session, reason });
  });
  return events;
}

function _makeSignInReply(session: Session) {
  return {
    userId: session.userId,
    email: session.email,
    accessToken: session.accessToken,
    accessTokenExpiresAt: session.accessTokenExpiresAt,
  };
}

function _createDeferred<T>(): Readonly<{
  promise: Promise<T>;
  resolve: (value: T) => void;
}> {
  let resolveFn: ((value: T) => void) | undefined;
  const promise = new Promise<T>((resolve) => {
    resolveFn = resolve;
  });
  return {
    promise,
    resolve: (value: T) => {
      resolveFn?.(value);
    },
  };
}

function _dispatchFakeIpcMessage(
  options: Readonly<{
    channel: string;
    message: unknown;
    handlers: FakeIpcHandlers;
    replyCallbacks: Map<string, (message: unknown) => void>;
  }>,
): void {
  const { channel, message, handlers, replyCallbacks } = options;
  const envelope = message as { id: string; payload: unknown };
  const key = `${channel}.reply:${envelope.id}`;
  const replyCb = replyCallbacks.get(key);
  if (replyCb === undefined) {
    return;
  }
  replyCallbacks.delete(key);
  const handler = handlers[channel];
  if (handler === undefined) {
    replyCb({
      id: envelope.id,
      ok: false,
      error: `Unhandled IPC channel ${channel}`,
    });
    return;
  }
  void Promise.resolve()
    .then(() => {
      return handler(envelope.payload);
    })
    .then(
      (result) => {
        replyCb({ id: envelope.id, ok: true, result });
      },
      (error: unknown) => {
        const msg = error instanceof Error ? error.message : String(error);
        replyCb({ id: envelope.id, ok: false, error: msg });
      },
    );
}

function _installFakeIpcBridge(handlers: FakeIpcHandlers): {
  sentChannels: string[];
} {
  const sentChannels: string[] = [];
  const replyCallbacks = new Map<string, (message: unknown) => void>();
  const bridge: IpcBridge = {
    once: (channel, callback, requestId) => {
      const key = `${channel}:${requestId ?? ""}`;
      replyCallbacks.set(key, callback);
      return () => {
        replyCallbacks.delete(key);
      };
    },
    send: (channel, message) => {
      sentChannels.push(channel);
      _dispatchFakeIpcMessage({ channel, message, handlers, replyCallbacks });
    },
  };
  __setIpcBridgeForTests(bridge);
  return { sentChannels };
}

beforeEach(() => {
  // Auth IPC waits for the desktop platform marker as well as the bridge.
  vi.stubGlobal("window", { __AVA_PLATFORM__: "desktop" });
});

afterEach(() => {
  activeUnsubscribes.splice(0).forEach((unsub) => {
    unsub();
  });
  __setIpcBridgeForTests(undefined);
  vi.unstubAllGlobals();
});

describe("DesktopAuthProvider", () => {
  it("notifies onAuthChange with token-refreshed and the committed session when auth.refreshIfNeeded returns refreshed true", async () => {
    const { sentChannels } = _installFakeIpcBridge({
      [AuthContracts.refreshIfNeeded.name]: () => {
        return { refreshed: true };
      },
      [AuthContracts.getSession.name]: () => {
        return { session: COMMITTED_SESSION };
      },
    });
    const events = _recordAuthEvents();
    await DesktopAuthProvider.refreshIfNeeded();
    expect(sentChannels).toEqual([
      AuthContracts.refreshIfNeeded.name,
      AuthContracts.getSession.name,
    ]);
    expect(events).toEqual([
      { session: COMMITTED_SESSION, reason: "token-refreshed" },
    ]);
  });

  it("does not notify onAuthChange when auth.refreshIfNeeded returns refreshed false", async () => {
    const getSessionSpy = vi.fn(() => {
      return { session: COMMITTED_SESSION };
    });
    const { sentChannels } = _installFakeIpcBridge({
      [AuthContracts.refreshIfNeeded.name]: () => {
        return { refreshed: false };
      },
      [AuthContracts.getSession.name]: getSessionSpy,
    });
    const listener = vi.fn();
    _subscribeForTest(listener);
    await DesktopAuthProvider.refreshIfNeeded();
    expect(sentChannels).toEqual([AuthContracts.refreshIfNeeded.name]);
    expect(getSessionSpy).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });

  it("does not emit token-refreshed if getSession returns null after refreshIfNeeded", async () => {
    const { sentChannels } = _installFakeIpcBridge({
      [AuthContracts.refreshIfNeeded.name]: () => {
        return { refreshed: true };
      },
      [AuthContracts.getSession.name]: () => {
        return { session: null };
      },
    });
    const listener = vi.fn();
    _subscribeForTest(listener);
    await DesktopAuthProvider.refreshIfNeeded();
    expect(sentChannels).toEqual([
      AuthContracts.refreshIfNeeded.name,
      AuthContracts.getSession.name,
    ]);
    expect(listener).not.toHaveBeenCalled();
  });

  it("does not emit token-refreshed when getSession returns an offline-cached session", async () => {
    const offlineSession: Session = {
      ...COMMITTED_SESSION,
      mode: "offline-cached",
    };
    const { sentChannels } = _installFakeIpcBridge({
      [AuthContracts.refreshIfNeeded.name]: () => {
        return { refreshed: true };
      },
      [AuthContracts.getSession.name]: () => {
        return { session: offlineSession };
      },
    });
    const listener = vi.fn();
    _subscribeForTest(listener);
    await DesktopAuthProvider.refreshIfNeeded();
    expect(sentChannels).toEqual([
      AuthContracts.refreshIfNeeded.name,
      AuthContracts.getSession.name,
    ]);
    expect(listener).not.toHaveBeenCalled();
  });

  it("notifies onAuthChange with signed-in on signIn and signed-out on signOut", async () => {
    _installFakeIpcBridge({
      [AuthContracts.signIn.name]: () => {
        return _makeSignInReply(COMMITTED_SESSION);
      },
      [AuthContracts.signOut.name]: () => {
        return { ok: true };
      },
    });
    const events = _recordAuthEvents();
    await DesktopAuthProvider.signIn({
      kind: "password",
      email: COMMITTED_SESSION.email,
      password: "secret",
    });
    await DesktopAuthProvider.signOut();
    expect(events).toEqual([
      { session: COMMITTED_SESSION, reason: "signed-in" },
      { session: undefined, reason: "signed-out" },
    ]);
  });

  it("never emits token-refreshed when concurrent signOut supersedes an in-flight refreshIfNeeded", async () => {
    const getSessionStarted = _createDeferred<void>();
    const getSessionDeferred = _createDeferred<{ session: Session | null }>();
    const { sentChannels } = _installFakeIpcBridge({
      [AuthContracts.refreshIfNeeded.name]: () => {
        return { refreshed: true };
      },
      [AuthContracts.getSession.name]: () => {
        getSessionStarted.resolve();
        return getSessionDeferred.promise;
      },
      [AuthContracts.signOut.name]: () => {
        return { ok: true };
      },
    });
    const events = _recordAuthEvents();
    const refreshPromise = DesktopAuthProvider.refreshIfNeeded();
    await getSessionStarted.promise;
    await DesktopAuthProvider.signOut();
    getSessionDeferred.resolve({ session: COMMITTED_SESSION });
    await refreshPromise;
    expect(sentChannels).toContain(AuthContracts.getSession.name);
    expect(events).toEqual([{ session: undefined, reason: "signed-out" }]);
  });

  it("never emits spurious token-refreshed when concurrent signIn supersedes an in-flight refreshIfNeeded", async () => {
    const getSessionStarted = _createDeferred<void>();
    const getSessionDeferred = _createDeferred<{ session: Session | null }>();
    const { sentChannels } = _installFakeIpcBridge({
      [AuthContracts.refreshIfNeeded.name]: () => {
        return { refreshed: true };
      },
      [AuthContracts.getSession.name]: () => {
        getSessionStarted.resolve();
        return getSessionDeferred.promise;
      },
      [AuthContracts.signIn.name]: () => {
        return _makeSignInReply(SECOND_USER_SESSION);
      },
    });
    const events = _recordAuthEvents();
    const refreshPromise = DesktopAuthProvider.refreshIfNeeded();
    await getSessionStarted.promise;
    await DesktopAuthProvider.signIn({
      kind: "password",
      email: SECOND_USER_SESSION.email,
      password: "secret",
    });
    getSessionDeferred.resolve({ session: SECOND_USER_SESSION });
    await refreshPromise;
    expect(sentChannels).toContain(AuthContracts.getSession.name);
    expect(events).toEqual([
      { session: SECOND_USER_SESSION, reason: "signed-in" },
    ]);
  });

  it.each(["sign-in", "sign-out"] as const)(
    "drops a refresh started while a %s is pending, once that succeeds",
    async (operation) => {
      const replyDeferred = _createDeferred<unknown>();
      const getSessionStarted = _createDeferred<void>();
      const getSessionDeferred = _createDeferred<{
        session: Session | null;
      }>();
      const { sentChannels } = _installFakeIpcBridge({
        [AuthContracts.signIn.name]: () => {
          return replyDeferred.promise;
        },
        [AuthContracts.signOut.name]: () => {
          return replyDeferred.promise;
        },
        [AuthContracts.refreshIfNeeded.name]: () => {
          return { refreshed: true };
        },
        [AuthContracts.getSession.name]: () => {
          // Only the first read, made by the stale refresh, is held open.
          const isStaleRead = !sentChannels
            .slice(0, -1)
            .includes(AuthContracts.getSession.name);
          getSessionStarted.resolve();
          return isStaleRead ? getSessionDeferred.promise : { session: null };
        },
      });
      const events = _recordAuthEvents();
      const transition =
        operation === "sign-in"
          ? DesktopAuthProvider.signIn({
              kind: "password",
              email: SECOND_USER_SESSION.email,
              password: "secret",
            })
          : DesktopAuthProvider.signOut();
      await vi.waitFor(() => {
        expect(sentChannels).toHaveLength(1);
      });
      const staleRefresh = DesktopAuthProvider.refreshIfNeeded();
      await getSessionStarted.promise;
      replyDeferred.resolve(
        operation === "sign-in"
          ? _makeSignInReply(SECOND_USER_SESSION)
          : { ok: true },
      );
      await transition;
      const laterRefresh = DesktopAuthProvider.refreshIfNeeded();
      expect(laterRefresh).not.toBe(staleRefresh);
      getSessionDeferred.resolve({ session: COMMITTED_SESSION });
      await Promise.all([staleRefresh, laterRefresh]);
      expect(events).toEqual([
        operation === "sign-in"
          ? { session: SECOND_USER_SESSION, reason: "signed-in" }
          : { session: undefined, reason: "signed-out" },
      ]);
    },
  );

  it("coalesces overlapping refreshIfNeeded calls into a single IPC refresh and one token-refreshed notification", async () => {
    const refreshDeferred = _createDeferred<{ refreshed: boolean }>();
    const { sentChannels } = _installFakeIpcBridge({
      [AuthContracts.refreshIfNeeded.name]: () => {
        return refreshDeferred.promise;
      },
      [AuthContracts.getSession.name]: () => {
        return { session: COMMITTED_SESSION };
      },
    });
    const events = _recordAuthEvents();
    const first = DesktopAuthProvider.refreshIfNeeded();
    const second = DesktopAuthProvider.refreshIfNeeded();
    refreshDeferred.resolve({ refreshed: true });
    await Promise.all([first, second]);
    expect(sentChannels).toEqual([
      AuthContracts.refreshIfNeeded.name,
      AuthContracts.getSession.name,
    ]);
    expect(events).toEqual([
      { session: COMMITTED_SESSION, reason: "token-refreshed" },
    ]);
  });

  it("propagates IPC rejections without notifying listeners and snapshots listeners during notify", async () => {
    let failMode: "refresh" | "session" | "none" = "refresh";
    _installFakeIpcBridge({
      [AuthContracts.refreshIfNeeded.name]: () => {
        if (failMode === "refresh") {
          throw new Error("refresh ipc failed");
        }
        return { refreshed: true };
      },
      [AuthContracts.getSession.name]: () => {
        if (failMode === "session") {
          throw new Error("getSession ipc failed");
        }
        return { session: COMMITTED_SESSION };
      },
    });
    const listener = vi.fn();
    const lateListener = vi.fn();
    _subscribeForTest((session, reason) => {
      listener(session, reason);
      _subscribeForTest(lateListener);
    });
    await expect(DesktopAuthProvider.refreshIfNeeded()).rejects.toThrow(
      "refresh ipc failed",
    );
    failMode = "session";
    await expect(DesktopAuthProvider.refreshIfNeeded()).rejects.toThrow(
      "getSession ipc failed",
    );
    expect(listener).not.toHaveBeenCalled();
    failMode = "none";
    await DesktopAuthProvider.refreshIfNeeded();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(lateListener).not.toHaveBeenCalled();
  });
});
