// @vitest-environment happy-dom
/**
 * Adversarial web GoTrue fencing tests for `AuthClient`: superseded sign-ins
 * landing during failed-winner reprobes, stale reconciliation writes clobbering
 * newer owners, and sign-out overlap/error reconciliation.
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

describe("AuthClient web reconciliation write and sign-out fencing", () => {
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

  it("clears superseded A landing during failed B reprobe so bootstrap never adopts A", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const signInA = mock.queueDeferredSignIn();
    const signInB = mock.queueDeferredSignIn();

    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    const attemptB = AuthClient.signIn({ email: "b@b.test", password: "b" });
    const reprobeGate = mock.pauseNextGetSession();

    signInB.failWith(new Error("invalid credentials"));
    await expect(attemptB).rejects.toThrow(/invalid credentials/i);
    await vi.waitFor(() => {
      expect(mock.auth.getSession).toHaveBeenCalledTimes(1);
    });

    signInA.finishWith(dataA);
    await expect(attemptA).rejects.toThrow(/superseded/i);

    reprobeGate.resolve();
    await vi.waitFor(() => {
      expect(JobSession.getSnapshot().state).toBe("signedOut");
    });

    expect((await mock.auth.getSession()).data.session).toBeNull();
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

  it("marks GoTrue dirty when stale setSession(B) finishes after C won and D started", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const dataB = makeWebSession("user-b");
    const dataC = makeWebSession("user-c");
    const signInA = mock.queueDeferredSignIn();
    const signInB = mock.queueDeferredSignIn();
    const signInC = mock.queueDeferredSignIn();
    const signInD = mock.queueDeferredSignIn();

    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    const attemptB = AuthClient.signIn({ email: "b@b.test", password: "b" });
    signInB.finishWith(dataB);
    await expect(attemptB).resolves.toMatchObject({ user: { id: "user-b" } });

    const setGate = mock.pauseNextSetSession();
    signInA.finishWith(dataA);
    await vi.waitFor(() => {
      expect(mock.auth.setSession).toHaveBeenCalledTimes(1);
    });

    const attemptC = AuthClient.signIn({ email: "c@c.test", password: "c" });
    signInC.finishWith(dataC);
    await expect(attemptC).resolves.toMatchObject({ user: { id: "user-c" } });
    const publishedAfterC = published.length;

    const attemptD = AuthClient.signIn({ email: "d@d.test", password: "d" });
    setGate.resolve();
    await expect(attemptA).rejects.toThrow(/superseded/i);

    signInD.failWith(new Error("wrong password"));
    await expect(attemptD).rejects.toThrow(/wrong password/i);
    await vi.waitFor(() => {
      expect(JobSession.getSnapshot().state).toBe("signedOut");
    });

    expect((await mock.auth.getSession()).data.session).toBeNull();
    expect(
      published.slice(publishedAfterC).some((item) => {
        return item.userId === "user-b";
      }),
    ).toBe(false);
  });

  it("clears dirty superseded A when overlapping signOut fails", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const signInA = mock.queueDeferredSignIn();
    const signOutOp = mock.queueDeferredSignOut();

    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    const signOutAttempt = AuthClient.signOut();

    signInA.finishWith(dataA);
    await expect(attemptA).rejects.toThrow(/superseded/i);

    signOutOp.failWith(new Error("network down"));
    await expect(signOutAttempt).rejects.toThrow(/network down/i);
    await vi.waitFor(() => {
      expect(JobSession.getSnapshot().state).toBe("signedOut");
    });

    expect((await mock.auth.getSession()).data.session).toBeNull();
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

  it("reconciles GoTrue to signedOut when superseded A persists before signOut resolves", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const signInA = mock.queueDeferredSignIn();
    const signOutOp = mock.queueDeferredSignOut();

    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    const signOutAttempt = AuthClient.signOut();

    signInA.finishWith(dataA);
    await expect(attemptA).rejects.toThrow(/superseded/i);

    signOutOp.succeedWithoutClearing();
    await signOutAttempt;

    expect((await mock.auth.getSession()).data.session).toBeNull();
    expect(published.at(-1)).toEqual({
      event: "SIGNED_OUT",
      userId: undefined,
    });
    expect(JobSession.getSnapshot().state).toBe("signedOut");
  });

  it("reconciles GoTrue back to winning B when superseded signOut clears storage then errors", async () => {
    const mock = _getGoTrue();
    const dataB = makeWebSession("user-b");
    const signOutOp = mock.queueDeferredSignOut();
    const signInB = mock.queueDeferredSignIn();

    const signOutAttempt = AuthClient.signOut();
    await vi.waitFor(() => {
      expect(mock.auth.signOut).toHaveBeenCalledTimes(1);
    });
    const attemptB = AuthClient.signIn({ email: "b@b.test", password: "b" });
    signInB.finishWith(dataB);
    await expect(attemptB).resolves.toMatchObject({ user: { id: "user-b" } });

    signOutOp.clearAndFailWith(new Error("revoke failed"));
    await expect(signOutAttempt).rejects.toThrow(/revoke failed/i);

    await JobSession.recheck();
    expect((await mock.auth.getSession()).data.session?.user.id).toBe("user-b");
    expect(published.at(-1)).toEqual({ event: "SIGNED_IN", userId: "user-b" });
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "ready",
      scope: { platform: "web", userId: "user-b" },
    });
  });
});
