/** A fake desktop auth provider for the `AuthClient` desktop routing tests. */
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import type {
  AuthChangeReason,
  AuthProvider,
  Session as PlatformSession,
} from "$/platform/types/AuthProvider.types";
import type { PlatformImpls } from "@/config/platform/PlatformProvider/PlatformProvider";

/** A session for the given user. */
export function _makeSession(options: {
  email: string;
  userId?: string;
  accessToken?: string;
}): PlatformSession {
  const { email, userId = "user-1", accessToken = "access-1" } = options;
  return {
    userId,
    email,
    accessToken,
    accessTokenExpiresAt: Date.now() + 3_600_000,
    mode: "online",
  };
}

/** An `AuthProvider` whose auth events and listeners a test can drive. */
export type FakeAuthProvider = AuthProvider & {
  emitAuthChange: (
    options: Readonly<{
      session: PlatformSession | undefined;
      reason?: AuthChangeReason;
    }>,
  ) => void;
  getListenerCount: () => number;
  unsubscribeSpy: ReturnType<typeof vi.fn>;
};

/** Holds the current session and tells every listener when it changes. */
function _createAuthEmitter(session: PlatformSession | undefined) {
  const listeners = new Set<Parameters<AuthProvider["onAuthChange"]>[0]>();
  let current = session;
  const emitAuthChange: FakeAuthProvider["emitAuthChange"] = (options) => {
    current = options.session;
    listeners.forEach((cb) => {
      cb(options.session, options.reason);
    });
  };
  const getCurrent = (): PlatformSession | undefined => {
    return current;
  };
  return { emitAuthChange, listeners, getCurrent };
}

/** A desktop auth provider starting from `session`. */
export function _createFakeProvider(
  session: PlatformSession | undefined,
): FakeAuthProvider {
  const { emitAuthChange, listeners, getCurrent } = _createAuthEmitter(session);
  const unsubscribeSpy = vi.fn();
  return {
    emitAuthChange,
    getListenerCount: () => {
      return listeners.size;
    },
    unsubscribeSpy,
    getSession: vi.fn(async () => {
      return getCurrent();
    }),
    signIn: vi.fn(async (credentials) => {
      if (credentials.kind !== "password") {
        throw new Error("only password sign-in supported in test");
      }
      const nextSession = _makeSession({ email: credentials.email });
      emitAuthChange({ session: nextSession, reason: "signed-in" });
      return nextSession;
    }),
    signOut: vi.fn(async () => {
      emitAuthChange({ session: undefined, reason: "signed-out" });
    }),
    refreshIfNeeded: vi.fn(async () => {}),
    onAuthChange: (callback) => {
      listeners.add(callback);
      return () => {
        listeners.delete(callback);
        unsubscribeSpy();
      };
    },
  };
}

/** Registers the provider as the platform implementation. */
export function _installProvider(authProvider: AuthProvider): void {
  PlatformRegistry.setImpls(
    createPartialDoubleForTest<PlatformImpls>({ authProvider }),
  );
}
