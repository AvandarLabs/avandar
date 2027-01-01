/** Sessions and a fake IPC bridge for the `DesktopAuthProvider` tests. */
import { DesktopAuthProvider } from "$/platform/desktop/DesktopAuthProvider.ts";
import { __setIpcBridgeForTests } from "$/platform/ipc/client.ts";
import type { IpcBridge } from "$/platform/ipc/client.ts";
import type {
  AuthChangeReason,
  Session,
} from "$/platform/types/AuthProvider.types.ts";

/** The session the main process commits. */
export const COMMITTED_SESSION: Session = {
  userId: "11111111-1111-4111-8111-111111111111",
  email: "desktop@avandarlabs.com",
  accessToken: "fresh-access-token",
  accessTokenExpiresAt: 1_900_000_000_000,
  mode: "online",
};

/** A session for a different user. */
export const SECOND_USER_SESSION: Session = {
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

/** Unsubscribers to run after each test. */
export const activeUnsubscribes: Array<() => void> = [];

/** Subscribes and records the unsubscriber for cleanup. */
export function _subscribeForTest(
  listener: (session: Session | undefined, reason?: AuthChangeReason) => void,
): void {
  activeUnsubscribes.push(DesktopAuthProvider.onAuthChange(listener));
}

/** Collects every auth event from now on. */
export function _recordAuthEvents(): RecordedAuthEvent[] {
  const events: RecordedAuthEvent[] = [];
  _subscribeForTest((session, reason) => {
    events.push({ session, reason });
  });
  return events;
}

/** The main process's reply to a sign-in. */
export function _makeSignInReply(
  session: Session,
): Pick<Session, "userId" | "email" | "accessToken" | "accessTokenExpiresAt"> {
  return {
    userId: session.userId,
    email: session.email,
    accessToken: session.accessToken,
    accessTokenExpiresAt: session.accessTokenExpiresAt,
  };
}

/** A promise the test resolves when it chooses. */
export function _createDeferred<T>(): Readonly<{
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

/** Installs a bridge that answers from `handlers`. */
export function _installFakeIpcBridge(handlers: FakeIpcHandlers): {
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
