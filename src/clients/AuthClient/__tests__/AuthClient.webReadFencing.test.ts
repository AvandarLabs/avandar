// @vitest-environment happy-dom
/**
 * Web read-path fencing tests for `AuthClient.readSessionForAuth` and
 * `AuthClient.getCurrentSession`: late dirty sign-in cleanup on bootstrap
 * retry, failed local sign-out retry gating, mid-reconcile queue ordering, and
 * in-flight contamination checks.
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

describe("AuthClient web session read fencing", () => {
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

  it("clears late superseded A during bootstrap retry after failed B reprobe was unavailable", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const signInA = mock.queueDeferredSignIn();
    const signInB = mock.queueDeferredSignIn();

    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    const attemptB = AuthClient.signIn({ email: "b@b.test", password: "b" });
    mock.auth.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: new Error("temporary storage outage"),
    });

    signInB.failWith(new Error("invalid credentials"));
    await expect(attemptB).rejects.toThrow(/invalid credentials/i);
    await vi.waitFor(() => {
      expect(JobSession.isTransitioning()).toBe(false);
    });

    // Superseded A lands after B's reprobe already marked bootstrap pending.
    signInA.finishWith(dataA);
    await expect(attemptA).rejects.toThrow(/superseded/i);
    expect(mock.getCurrent()?.user.id).toBe("user-a");

    // Bootstrap retry reads through AuthClient and cleans A before returning.
    expect(await AuthClient.readSessionForAuth()).toEqual({
      kind: "known",
      session: undefined,
    });
    expect(mock.getCurrent()).toBeNull();
    expect(
      published.some((item) => {
        return item.userId === "user-a";
      }),
    ).toBe(false);
  });

  it("refuses to adopt dirty A while local sign-out keeps failing, then clears once it recovers", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const signInA = mock.queueDeferredSignIn();
    const signInB = mock.queueDeferredSignIn();

    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    const attemptB = AuthClient.signIn({ email: "b@b.test", password: "b" });

    signInA.finishWith(dataA);
    await expect(attemptA).rejects.toThrow(/superseded/i);

    const storageError = { error: new Error("local storage locked") };
    mock.auth.signOut
      .mockResolvedValueOnce(storageError)
      .mockResolvedValueOnce(storageError)
      .mockResolvedValueOnce(storageError);

    signInB.failWith(new Error("invalid credentials"));
    await expect(attemptB).rejects.toThrow(/invalid credentials/i);
    await vi.waitFor(() => {
      expect(JobSession.isTransitioning()).toBe(false);
    });
    expect(mock.getCurrent()?.user.id).toBe("user-a");

    // While local sign-out still fails, bootstrap retry stays unavailable.
    expect(await AuthClient.readSessionForAuth()).toEqual({
      kind: "unavailable",
    });
    expect(await AuthClient.getCurrentSession()).toBeUndefined();
    expect(mock.getCurrent()).toBeNull();

    // Subsequent clean read confirms signed out without ever adopting A.
    expect(await AuthClient.readSessionForAuth()).toEqual({
      kind: "known",
      session: undefined,
    });
    expect(
      published.some((item) => {
        return item.userId === "user-a";
      }),
    ).toBe(false);
  });

  it("awaits pending web reconciliation writes so mid-reconcile reads observe winning B", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const dataB = makeWebSession("user-b");
    const signInA = mock.queueDeferredSignIn();
    const signInB = mock.queueDeferredSignIn();

    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    const attemptB = AuthClient.signIn({ email: "b@b.test", password: "b" });
    signInB.finishWith(dataB);
    await expect(attemptB).resolves.toMatchObject({ user: { id: "user-b" } });

    const setGate = mock.pauseNextSetSession();
    try {
      signInA.finishWith(dataA);
      await vi.waitFor(() => {
        expect(mock.auth.setSession).toHaveBeenCalledTimes(1);
      });
      // GoTrue currently holds superseded A while setSession(B) is queued.
      expect(mock.getCurrent()?.user.id).toBe("user-a");

      let readSettled = false;
      const readPromise = AuthClient.readSessionForAuth().then((res) => {
        readSettled = true;
        return res;
      });
      const sessionPromise = AuthClient.getCurrentSession();
      await Promise.resolve();
      await Promise.resolve();
      expect(readSettled).toBe(false);

      setGate.resolve();
      await expect(attemptA).rejects.toThrow(/superseded/i);

      const readResult = await readPromise;
      expect(readResult).toEqual({ kind: "known", session: dataB.session });
      expect((await sessionPromise)?.user.id).toBe("user-b");
    } finally {
      setGate.resolve();
      await attemptA.catch(() => {});
    }
  });

  it("does not return a contaminated session if dirty state flips during getSession", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const signInA = mock.queueDeferredSignIn();
    const signInB = mock.queueDeferredSignIn();

    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    const attemptB = AuthClient.signIn({ email: "b@b.test", password: "b" });
    mock.auth.getSession.mockResolvedValueOnce({
      data: { session: null },
      error: new Error("temporary storage outage"),
    });

    signInB.failWith(new Error("invalid credentials"));
    await expect(attemptB).rejects.toThrow(/invalid credentials/i);
    await vi.waitFor(() => {
      expect(JobSession.isTransitioning()).toBe(false);
    });

    const getGate = mock.pauseNextGetSession();
    try {
      const pendingRead = AuthClient.readSessionForAuth();
      await vi.waitFor(() => {
        expect(mock.auth.getSession).toHaveBeenCalledTimes(2);
      });

      // Late superseded A lands while readSessionForAuth is mid-getSession.
      signInA.finishWith(dataA);
      await expect(attemptA).rejects.toThrow(/superseded/i);
      getGate.resolve();

      expect(await pendingRead).toEqual({ kind: "unavailable" });
      expect(await AuthClient.readSessionForAuth()).toEqual({
        kind: "known",
        session: undefined,
      });
      expect(mock.getCurrent()).toBeNull();
    } finally {
      getGate.resolve();
    }
  });

  it("rejects stale read when dirty state undergoes false-true-false ABA during getSession", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const dataB = makeWebSession("user-b");
    const signInA = mock.queueDeferredSignIn();
    const signInB = mock.queueDeferredSignIn();

    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    const attemptB = AuthClient.signIn({ email: "b@b.test", password: "b" });
    signInB.finishWith(dataB);
    await expect(attemptB).resolves.toMatchObject({ user: { id: "user-b" } });

    const getGate = mock.pauseNextGetSession();
    try {
      const pendingRead = AuthClient.readSessionForAuth();
      await vi.waitFor(() => {
        expect(mock.auth.getSession).toHaveBeenCalledTimes(1);
      });

      // Superseded A lands and restore fallback signs out GoTrue at same seq.
      mock.failNextSetSession(new Error("refresh expired"));
      signInA.finishWith(dataA);
      await expect(attemptA).rejects.toThrow(/superseded/i);
      expect(mock.getCurrent()).toBeNull();

      getGate.resolve();
      expect(await pendingRead).toEqual({ kind: "unavailable" });
      expect(await AuthClient.readSessionForAuth()).toEqual({
        kind: "known",
        session: undefined,
      });
    } finally {
      getGate.resolve();
      await attemptA.catch(() => {});
    }
  });
});
