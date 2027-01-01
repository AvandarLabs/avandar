// @vitest-environment happy-dom
/**
 * Web read-path fencing tests for `AuthClient.readSessionForAuth` and
 * `AuthClient.getCurrentSession`: late dirty sign-in cleanup on bootstrap
 * retry, failed local sign-out retry gating, mid-reconcile queue ordering, and
 * active-transition / in-flight contamination checks.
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

async function _startFailedBWithUnavailableReprobe(mock: StatefulGoTrueMock) {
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
  return { signInA, attemptA };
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
    const { signInA, attemptA } =
      await _startFailedBWithUnavailableReprobe(mock);

    signInA.finishWith(dataA);
    await expect(attemptA).rejects.toThrow(/superseded/i);
    expect(mock.getCurrent()?.user.id).toBe("user-a");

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

    expect(await AuthClient.readSessionForAuth()).toEqual({
      kind: "unavailable",
    });
    expect(await AuthClient.getCurrentSession()).toBeUndefined();
    expect(mock.getCurrent()).toBeNull();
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
      expect(await readPromise).toEqual({
        kind: "known",
        session: dataB.session,
      });
      expect((await sessionPromise)?.user.id).toBe("user-b");
    } finally {
      setGate.resolve();
      await attemptA.catch(() => {});
    }
  });

  it("does not return a contaminated session if dirty state flips during getSession", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const { signInA, attemptA } =
      await _startFailedBWithUnavailableReprobe(mock);

    const getGate = mock.pauseNextGetSession();
    try {
      const pendingRead = AuthClient.readSessionForAuth();
      await vi.waitFor(() => {
        expect(mock.auth.getSession).toHaveBeenCalledTimes(2);
      });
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

  it("returns unavailable during active signOut or signIn while JobSession is transitioning", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const dataB = makeWebSession("user-b");
    const signInA = mock.queueDeferredSignIn();
    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    signInA.finishWith(dataA);
    await expect(attemptA).resolves.toMatchObject({ user: { id: "user-a" } });

    const signOutOp = mock.queueDeferredSignOut();
    const signOutAttempt = AuthClient.signOut();
    try {
      expect(JobSession.isTransitioning()).toBe(true);
      expect(await AuthClient.readSessionForAuth()).toEqual({
        kind: "unavailable",
      });
      expect(await AuthClient.getCurrentSession()).toBeUndefined();
      expect(mock.auth.getSession).not.toHaveBeenCalled();
    } finally {
      signOutOp.succeedWithoutClearing();
      await signOutAttempt.catch(() => {});
    }

    const signInB = mock.queueDeferredSignIn();
    const attemptB = AuthClient.signIn({ email: "b@b.test", password: "b" });
    try {
      expect(JobSession.isTransitioning()).toBe(true);
      expect(await AuthClient.readSessionForAuth()).toEqual({
        kind: "unavailable",
      });
      expect(mock.auth.getSession).not.toHaveBeenCalled();
      signInB.finishWith(dataB);
      await expect(attemptB).resolves.toMatchObject({ user: { id: "user-b" } });
      expect(await AuthClient.readSessionForAuth()).toEqual({
        kind: "known",
        session: dataB.session,
      });
    } finally {
      signInB.finishWith(dataB);
      await attemptB.catch(() => {});
    }
  });

  it("rechecks a guard read overtaken by a complete reauthentication", async () => {
    const mock = _getGoTrue();
    const { credentials, data } = await _signInCurrentUser(mock);

    const gate = mock.pauseNextGetSession();
    const pending = AuthClient.getCurrentSession();
    await vi.waitFor(() => {
      expect(mock.auth.getSession).toHaveBeenCalledTimes(1);
    });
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

  it("refuses unconfirmed reads while superseded A is still pending after failed B unavailable reprobe", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const { signInA, attemptA } =
      await _startFailedBWithUnavailableReprobe(mock);

    try {
      // Simulate GoTrue writing A before signInWebSdk(A) marks dirty.
      mock.auth.getSession.mockResolvedValueOnce({
        data: { session: dataA.session },
        error: null,
      });
      expect(await AuthClient.readSessionForAuth()).toEqual({
        kind: "unavailable",
      });

      signInA.finishWith(dataA);
      await expect(attemptA).rejects.toThrow(/superseded/i);
      expect(await AuthClient.readSessionForAuth()).toEqual({
        kind: "known",
        session: undefined,
      });
      expect(mock.getCurrent()).toBeNull();
    } finally {
      signInA.finishWith(dataA);
      await attemptA.catch(() => {});
    }
  });
});
