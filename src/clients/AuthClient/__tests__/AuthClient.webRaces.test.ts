// @vitest-environment happy-dom
/**
 * Stateful GoTrue concurrency and reconciliation tests for web `AuthClient`:
 * superseded sign-in recovery, independent sign-outs, failed-winner cleanup,
 * and mid-reconciliation fencing against newer transitions.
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

describe("AuthClient web GoTrue reconciliation races", () => {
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

  it("reconciles GoTrue back to User B when superseded A finishes late", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const dataB = makeWebSession("user-b");
    const signInA = mock.queueDeferredSignIn();
    const signInB = mock.queueDeferredSignIn();

    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    const attemptB = AuthClient.signIn({ email: "b@b.test", password: "b" });
    signInB.finishWith(dataB);
    await expect(attemptB).resolves.toMatchObject({ user: { id: "user-b" } });

    signInA.finishWith(dataA);
    await expect(attemptA).rejects.toThrow(/superseded/i);

    await JobSession.recheck();
    expect((await mock.auth.getSession()).data.session?.user.id).toBe("user-b");
    expect(published.at(-1)).toEqual({ event: "SIGNED_IN", userId: "user-b" });
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "ready",
      scope: { platform: "web", userId: "user-b" },
    });
  });

  it("clears resurrected A when sign-out finishes before superseded A", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const signInA = mock.queueDeferredSignIn();
    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    await AuthClient.signOut();

    signInA.finishWith(dataA);
    await expect(attemptA).rejects.toThrow(/superseded/i);

    expect((await mock.auth.getSession()).data.session).toBeNull();
    expect(published.at(-1)).toEqual({
      event: "SIGNED_OUT",
      userId: undefined,
    });
    expect(JobSession.getSnapshot().state).toBe("signedOut");
  });

  it("preserves independent SIGNED_OUT while A is pending after B won", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const dataB = makeWebSession("user-b");
    const signInA = mock.queueDeferredSignIn();
    const signInB = mock.queueDeferredSignIn();

    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    const attemptB = AuthClient.signIn({ email: "b@b.test", password: "b" });
    signInB.finishWith(dataB);
    await expect(attemptB).resolves.toMatchObject({ user: { id: "user-b" } });

    mock.emitExternalSignedOut();
    expect(published.at(-1)).toEqual({
      event: "SIGNED_OUT",
      userId: undefined,
    });
    expect(JobSession.getSnapshot().state).toBe("signedOut");

    signInA.finishWith(dataA);
    await expect(attemptA).rejects.toThrow(/superseded/i);

    expect(mock.auth.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect((await mock.auth.getSession()).data.session).toBeNull();
    expect(published.at(-1)).toEqual({
      event: "SIGNED_OUT",
      userId: undefined,
    });
    expect(JobSession.getSnapshot().state).toBe("signedOut");
  });

  it("does not resurrect superseded A when winning B fails", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const signInA = mock.queueDeferredSignIn();
    const signInB = mock.queueDeferredSignIn();

    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    const attemptB = AuthClient.signIn({ email: "b@b.test", password: "b" });
    signInA.finishWith(dataA);
    await expect(attemptA).rejects.toThrow(/superseded/i);

    signInB.failWith(new Error("invalid credentials"));
    await expect(attemptB).rejects.toThrow(/invalid credentials/i);

    await vi.waitFor(() => {
      expect(JobSession.getSnapshot().state).toBe("signedOut");
    });
    expect((await mock.auth.getSession()).data.session).toBeNull();
    expect(
      published.some((item) => {
        return item.userId === "user-a";
      }),
    ).toBe(false);
  });

  it("fences mid-reconciliation setSession against external SIGNED_OUT", async () => {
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
    signInA.finishWith(dataA);
    await vi.waitFor(() => {
      expect(mock.auth.setSession).toHaveBeenCalledTimes(1);
    });

    mock.emitExternalSignedOut();
    expect(JobSession.getSnapshot().state).toBe("signedOut");

    setGate.resolve();
    await expect(attemptA).rejects.toThrow(/superseded/i);

    expect((await mock.auth.getSession()).data.session).toBeNull();
    expect(published.at(-1)).toEqual({
      event: "SIGNED_OUT",
      userId: undefined,
    });
    expect(JobSession.getSnapshot().state).toBe("signedOut");
  });

  it("stops stale reconciliation probe when a newer signIn C wins", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const dataB = makeWebSession("user-b");
    const dataC = makeWebSession("user-c");
    const signInA = mock.queueDeferredSignIn();
    const signInB = mock.queueDeferredSignIn();
    const signInC = mock.queueDeferredSignIn();

    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    const attemptB = AuthClient.signIn({ email: "b@b.test", password: "b" });
    signInB.finishWith(dataB);
    await expect(attemptB).resolves.toMatchObject({ user: { id: "user-b" } });

    const probeGate = mock.pauseNextGetSession();
    signInA.finishWith(dataA);
    await vi.waitFor(() => {
      expect(mock.auth.getSession).toHaveBeenCalledTimes(1);
    });

    const attemptC = AuthClient.signIn({ email: "c@c.test", password: "c" });
    signInC.finishWith(dataC);
    await expect(attemptC).resolves.toMatchObject({ user: { id: "user-c" } });

    probeGate.resolve();
    await expect(attemptA).rejects.toThrow(/superseded/i);

    await JobSession.recheck();
    expect(mock.auth.setSession).not.toHaveBeenCalled();
    expect((await mock.auth.getSession()).data.session?.user.id).toBe("user-c");
    expect(published.at(-1)).toEqual({ event: "SIGNED_IN", userId: "user-c" });
    expect(JobSession.getSnapshot()).toMatchObject({
      state: "ready",
      scope: { platform: "web", userId: "user-c" },
    });
  });

  it("clears superseded A and aligns state when setSession fails", async () => {
    const mock = _getGoTrue();
    const dataA = makeWebSession("user-a");
    const dataB = makeWebSession("user-b");
    const signInA = mock.queueDeferredSignIn();
    const signInB = mock.queueDeferredSignIn();

    const attemptA = AuthClient.signIn({ email: "a@a.test", password: "a" });
    const attemptB = AuthClient.signIn({ email: "b@b.test", password: "b" });
    signInB.finishWith(dataB);
    await expect(attemptB).resolves.toMatchObject({ user: { id: "user-b" } });

    mock.failNextSetSession(new Error("refresh expired"));
    signInA.finishWith(dataA);
    await expect(attemptA).rejects.toThrow(/superseded/i);

    expect((await mock.auth.getSession()).data.session).toBeNull();
    expect(published.at(-1)).toEqual({
      event: "SIGNED_OUT",
      userId: undefined,
    });
    expect(JobSession.getSnapshot().state).toBe("signedOut");
  });
});
