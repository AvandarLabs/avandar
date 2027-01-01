// @vitest-environment happy-dom
/**
 * Web session reads while the browser user signs in again: guard reads answer
 * from the live session, and a sign-out or another account discards them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { AuthClient } from "../AuthClient";
import {
  configureWebJobSessionForGoTrue,
  createStatefulGoTrueMock,
  makeWebSession,
} from "./AuthClient.webRaces.fixtures";
import type { StatefulGoTrueMock } from "./AuthClient.webRaces.fixtures";
import type { AuthChangeEvent } from "@supabase/supabase-js";

const goTrue = vi.hoisted(() => {
  return { instance: undefined as StatefulGoTrueMock | undefined };
});

vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        if (goTrue.instance === undefined) {
          goTrue.instance = createStatefulGoTrueMock();
        }
        return { auth: goTrue.instance.auth };
      },
    },
  };
});

vi.mock("$/platform/isDesktop", () => {
  return {
    isDesktop: () => {
      return false;
    },
  };
});

function _getGoTrue(): StatefulGoTrueMock {
  if (goTrue.instance === undefined) {
    goTrue.instance = createStatefulGoTrueMock();
  }
  return goTrue.instance;
}

function _startSignIn(userId: "user-a" | "user-b") {
  const deferred = _getGoTrue().queueDeferredSignIn();
  const attempt = AuthClient.signIn({
    email: `${userId}@example.com`,
    password: crypto.randomUUID(),
  });
  return { ...deferred, attempt };
}

async function _holdGuardRead(mock: StatefulGoTrueMock) {
  const gate = mock.pauseNextGetSession();
  const pending = AuthClient.getCurrentSession();
  await vi.waitFor(() => {
    expect(mock.auth.getSession).toHaveBeenCalledTimes(1);
  });
  return { gate, pending };
}

async function _expectGuardAccessOnly(): Promise<void> {
  expect.soft((await AuthClient.getCurrentSession())?.user.id).toBe("user-a");
  expect(JobSession.isTransitioning()).toBe(true);
  expect(JobSession.getSnapshot().scope).toBeUndefined();
  expect(await AuthClient.readSessionForAuth()).toEqual({
    kind: "unavailable",
  });
}

async function _signInCurrentUser(mock: StatefulGoTrueMock) {
  const data = makeWebSession("user-a");
  const credentials = { email: "user-a@example.com", password: "initial" };
  const initial = mock.queueDeferredSignIn();
  const attempt = AuthClient.signIn(credentials);
  initial.finishWith(data);
  await attempt;
  return { credentials, data };
}

describe("AuthClient web reads during reauthentication", () => {
  const published: Array<{
    event: AuthChangeEvent;
    userId: string | undefined;
  }> = [];
  let unsubscribe = (): void => {};

  beforeEach(() => {
    const mock = _getGoTrue();
    vi.clearAllMocks();
    mock.reset();
    published.length = 0;
    AuthClient.resetManualSignOut();
    configureWebJobSessionForGoTrue(mock);
    const sub = AuthClient.onAuthStateChange((event, session) => {
      JobSession.observe(event, session?.user.id);
      published.push({ event, userId: session?.user.id });
    });
    unsubscribe = () => {
      sub.unsubscribe();
    };
  });

  afterEach(() => {
    unsubscribe();
    JobSession.__resetForTests();
    AuthClient.resetManualSignOut();
  });

  it("rechecks a guard read overtaken by a complete reauthentication", async () => {
    const mock = _getGoTrue();
    const { credentials, data } = await _signInCurrentUser(mock);

    const { gate, pending } = await _holdGuardRead(mock);
    const deferredSignIn = mock.queueDeferredSignIn();
    const attempt = AuthClient.signIn(credentials);
    deferredSignIn.finishWith({
      user: data.user,
      session: { ...data.session, access_token: "renewed" },
    });
    await attempt;
    gate.resolve();
    expect((await pending)?.access_token).toBe("renewed");
  });

  it("reads the same browser user while reauthentication keeps job access closed", async () => {
    const mock = _getGoTrue();
    const { credentials, data } = await _signInCurrentUser(mock);
    const signIn = mock.queueDeferredSignIn();
    const attempt = AuthClient.signIn(credentials);
    try {
      const read = vi.fn();
      void AuthClient.getCurrentSession().then(read);
      await vi.waitFor(() => {
        expect(read).toHaveBeenCalledWith(data.session);
      });
      expect(JobSession.isTransitioning()).toBe(true);
      expect(JobSession.getSnapshot().scope).toBeUndefined();
      expect(await AuthClient.readSessionForAuth()).toEqual({
        kind: "unavailable",
      });
    } finally {
      signIn.finishWith(data);
      await attempt;
    }
  });

  it.each(["app", "external"])(
    "discards a browser read held across an %s sign-out",
    async (source) => {
      const mock = _getGoTrue();
      const { credentials, data } = await _signInCurrentUser(mock);
      const signIn = mock.queueDeferredSignIn();
      const attempt = AuthClient.signIn(credentials);
      const gate = mock.pauseNextGetSession();
      const pending = AuthClient.getCurrentSession();
      try {
        await vi.waitFor(() => {
          expect(mock.auth.getSession).toHaveBeenCalledTimes(1);
        });
        if (source === "app") {
          await AuthClient.signOut();
        } else {
          mock.emitExternalSignedOut();
        }
        gate.resolve();
        expect(await pending).toBeUndefined();
      } finally {
        gate.resolve();
        signIn.finishWith(data);
        await attempt.catch(() => {});
      }
      await expect(attempt).rejects.toThrow(/superseded/i);
      expect(await AuthClient.getCurrentSession()).toBeUndefined();
      expect(published.at(-1)?.event).toBe("SIGNED_OUT");
    },
  );

  it.each([2, 3])(
    "keeps the browser user through %i overlapping reauthentications when the newest fails",
    async (count) => {
      const mock = _getGoTrue();
      const { data } = await _signInCurrentUser(mock);
      const first = _startSignIn("user-a");
      const { gate, pending } = await _holdGuardRead(mock);
      const middle = count === 3 ? _startSignIn("user-a") : undefined;
      const latest = _startSignIn("user-a");
      gate.resolve();
      expect.soft((await pending)?.user.id).toBe("user-a");
      await _expectGuardAccessOnly();
      if (middle) {
        middle.failWith(new Error("middle failed"));
        await expect(middle.attempt).rejects.toThrow("middle failed");
        await _expectGuardAccessOnly();
      }
      first.finishWith({
        user: data.user,
        session: { ...data.session, access_token: "renewed" },
      });
      await expect(first.attempt).rejects.toThrow(/superseded/i);
      await _expectGuardAccessOnly();

      latest.failWith(new Error("latest failed"));
      await expect(latest.attempt).rejects.toThrow("latest failed");
      await vi.waitFor(() => {
        expect(JobSession.isTransitioning()).toBe(false);
      });
      expect((await AuthClient.getCurrentSession())?.user.id).toBe("user-a");
      expect(published).not.toContainEqual(
        expect.objectContaining({ event: "SIGNED_OUT" }),
      );
    },
  );

  it.each(["app", "external"])(
    "keeps the user signed out after an %s sign-out overtakes two reauthentications",
    async (source) => {
      const mock = _getGoTrue();
      const { data } = await _signInCurrentUser(mock);
      const first = _startSignIn("user-a");
      const second = _startSignIn("user-a");
      if (source === "app") {
        await AuthClient.signOut();
      } else {
        mock.emitExternalSignedOut();
      }
      first.finishWith(data);
      await expect(first.attempt).rejects.toThrow(/superseded/i);
      expect(await AuthClient.getCurrentSession()).toBeUndefined();
      second.finishWith(data);
      await expect(second.attempt).rejects.toThrow(/superseded/i);
      expect(await AuthClient.getCurrentSession()).toBeUndefined();
      expect(mock.getCurrent()).toBeNull();
      expect(published.at(-1)?.event).toBe("SIGNED_OUT");
    },
  );

  it("clears a reauthentication that lands while sign-out is pending", async () => {
    const mock = _getGoTrue();
    const { data } = await _signInCurrentUser(mock);
    const first = _startSignIn("user-a");
    const second = _startSignIn("user-a");
    const out = mock.queueDeferredSignOut();
    const signingOut = AuthClient.signOut();
    await vi.waitFor(() => {
      expect(mock.auth.signOut).toHaveBeenCalledTimes(1);
    });
    first.finishWith(data);
    await expect(first.attempt).rejects.toThrow(/superseded/i);
    expect(await AuthClient.getCurrentSession()).toBeUndefined();
    out.succeedWithoutClearing();
    await signingOut;
    second.failWith(new Error("sign-in failed"));
    await expect(second.attempt).rejects.toThrow("sign-in failed");
    expect(await AuthClient.getCurrentSession()).toBeUndefined();
    expect(mock.getCurrent()).toBeNull();
  });

  it("clears a late reauthentication under a failed sign-in as another user", async () => {
    const mock = _getGoTrue();
    const { data } = await _signInCurrentUser(mock);
    const own = _startSignIn("user-a");
    const other = _startSignIn("user-b");
    own.finishWith(data);
    await expect(own.attempt).rejects.toThrow(/superseded/i);
    other.failWith(new Error("sign-in failed"));
    await expect(other.attempt).rejects.toThrow("sign-in failed");
    await vi.waitFor(() => {
      expect(JobSession.getSnapshot().state).toBe("signedOut");
    });
    expect(mock.getCurrent()).toBeNull();
  });

  it("discards a held guard read when a different account starts signing in", async () => {
    const mock = _getGoTrue();
    const { data } = await _signInCurrentUser(mock);
    const own = _startSignIn("user-a");
    const { gate, pending } = await _holdGuardRead(mock);
    const other = _startSignIn("user-b");
    gate.resolve();
    expect(await pending).toBeUndefined();

    other.finishWith(makeWebSession("user-b"));
    await other.attempt;
    own.finishWith(data);
    await expect(own.attempt).rejects.toThrow(/superseded/i);
  });

  it("discards a held guard read when recovery finds no session", async () => {
    const mock = _getGoTrue();
    await _signInCurrentUser(mock);
    const own = _startSignIn("user-a");
    const { gate, pending } = await _holdGuardRead(mock);
    mock.auth.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: null,
    });
    own.failWith(new Error("sign-in failed"));
    await expect(own.attempt).rejects.toThrow("sign-in failed");
    await vi.waitFor(() => {
      expect(JobSession.getSnapshot().state).toBe("signedOut");
    });
    gate.resolve();
    expect(await pending).toBeUndefined();
  });

  it("discards a held guard read when an older sign-in for another user lands", async () => {
    const mock = _getGoTrue();
    const other = _startSignIn("user-b");
    const { data } = await _signInCurrentUser(mock);
    const own = _startSignIn("user-a");
    const { gate, pending } = await _holdGuardRead(mock);
    other.finishWith(makeWebSession("user-b"));
    await expect(other.attempt).rejects.toThrow(/superseded/i);
    gate.resolve();
    expect(await pending).toBeUndefined();

    own.finishWith(data);
    await own.attempt;
  });

  it("rejects another browser user during same-user reauthentication", async () => {
    const mock = _getGoTrue();
    const { credentials, data } = await _signInCurrentUser(mock);
    const signIn = mock.queueDeferredSignIn();
    const attempt = AuthClient.signIn(credentials);
    mock.auth.getSession.mockResolvedValueOnce({
      data: { session: makeWebSession("user-b").session },
      error: null,
    });
    try {
      const read = vi.fn();
      void AuthClient.getCurrentSession().then(read);
      await vi.waitFor(() => {
        expect(read).toHaveBeenCalledWith(undefined);
      });
    } finally {
      signIn.finishWith(data);
      await attempt;
    }
  });

  it("withholds the previous session during a different account sign-in", async () => {
    const mock = _getGoTrue();
    await _signInCurrentUser(mock);
    const signIn = mock.queueDeferredSignIn();
    const attempt = AuthClient.signIn({
      email: "user-b@example.com",
      password: "other",
    });
    try {
      expect(await AuthClient.getCurrentSession()).toBeUndefined();
    } finally {
      signIn.finishWith(makeWebSession("user-b"));
      await attempt;
    }
    expect((await AuthClient.getCurrentSession())?.user.id).toBe("user-b");
  });

  it("reads the browser user during failed reauthentication recovery", async () => {
    const mock = _getGoTrue();
    const { credentials } = await _signInCurrentUser(mock);

    const deferredSignIn = mock.queueDeferredSignIn();
    const attempt = AuthClient.signIn(credentials);
    const duringSignIn = AuthClient.getCurrentSession();
    const reprobe = mock.pauseNextGetSession();
    deferredSignIn.failWith(new Error("sign-in failed"));
    await expect(attempt).rejects.toThrow("sign-in failed");
    const duringRecovery = AuthClient.getCurrentSession();
    expect(await AuthClient.readSessionForAuth()).toEqual({
      kind: "unavailable",
    });
    reprobe.resolve();
    expect((await duringSignIn)?.user.id).toBe("user-a");
    expect((await duringRecovery)?.user.id).toBe("user-a");
  });

  it("releases waiting reads on sign-out before a slow reauthentication returns", async () => {
    const mock = _getGoTrue();
    const { credentials, data } = await _signInCurrentUser(mock);

    const deferredSignIn = mock.queueDeferredSignIn();
    const attempt = AuthClient.signIn(credentials);
    const pending = AuthClient.getCurrentSession();
    await AuthClient.signOut();
    expect(await pending).toBeUndefined();
    deferredSignIn.finishWith(data);
    await expect(attempt).rejects.toThrow(/superseded/i);
    expect(await AuthClient.getCurrentSession()).toBeUndefined();
    expect(published.at(-1)?.event).toBe("SIGNED_OUT");
    expect(JobSession.getSnapshot().state).toBe("signedOut");
  });
});
