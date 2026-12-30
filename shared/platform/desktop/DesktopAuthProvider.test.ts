/**
 * Tests `DesktopAuthProvider` IPC propagation for sign-in, sign-out, and
 * committed `auth.refreshIfNeeded` transitions without mutating main-process
 * session storage.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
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

type FakeIpcHandlers = Readonly<Record<string, (payload: unknown) => unknown>>;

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
  try {
    replyCb({ id: envelope.id, ok: true, result: handler(envelope.payload) });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    replyCb({ id: envelope.id, ok: false, error: msg });
  }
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

afterEach(() => {
  __setIpcBridgeForTests(undefined);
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
    const events: Array<{
      session: Session | undefined;
      reason: AuthChangeReason | undefined;
    }> = [];
    const unsubscribe = DesktopAuthProvider.onAuthChange(
      (session, reason?: AuthChangeReason) => {
        events.push({ session, reason });
      },
    );

    try {
      await DesktopAuthProvider.refreshIfNeeded();
    } finally {
      unsubscribe();
    }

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
    const unsubscribe = DesktopAuthProvider.onAuthChange(listener);

    try {
      await DesktopAuthProvider.refreshIfNeeded();
    } finally {
      unsubscribe();
    }

    expect(sentChannels).toEqual([AuthContracts.refreshIfNeeded.name]);
    expect(getSessionSpy).not.toHaveBeenCalled();
    expect(listener).not.toHaveBeenCalled();
  });

  it("does not emit token-refreshed if getSession returns null after refreshIfNeeded", async () => {
    _installFakeIpcBridge({
      [AuthContracts.refreshIfNeeded.name]: () => {
        return { refreshed: true };
      },
      [AuthContracts.getSession.name]: () => {
        return { session: null };
      },
    });
    const listener = vi.fn();
    const unsubscribe = DesktopAuthProvider.onAuthChange(listener);

    try {
      await DesktopAuthProvider.refreshIfNeeded();
    } finally {
      unsubscribe();
    }

    expect(listener).not.toHaveBeenCalled();
  });

  it("notifies onAuthChange with signed-in on signIn and signed-out on signOut", async () => {
    _installFakeIpcBridge({
      [AuthContracts.signIn.name]: () => {
        return {
          userId: COMMITTED_SESSION.userId,
          email: COMMITTED_SESSION.email,
          accessToken: COMMITTED_SESSION.accessToken,
          accessTokenExpiresAt: COMMITTED_SESSION.accessTokenExpiresAt,
        };
      },
      [AuthContracts.signOut.name]: () => {
        return { ok: true };
      },
    });
    const events: Array<{
      session: Session | undefined;
      reason: AuthChangeReason | undefined;
    }> = [];
    const unsubscribe = DesktopAuthProvider.onAuthChange(
      (session, reason?: AuthChangeReason) => {
        events.push({ session, reason });
      },
    );

    try {
      await DesktopAuthProvider.signIn({
        kind: "password",
        email: COMMITTED_SESSION.email,
        password: "secret",
      });
      await DesktopAuthProvider.signOut();
    } finally {
      unsubscribe();
    }

    expect(events).toEqual([
      { session: COMMITTED_SESSION, reason: "signed-in" },
      { session: undefined, reason: "signed-out" },
    ]);
  });
});
