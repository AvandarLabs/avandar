/*
 * Unit tests for desktop auth session mode publication, job auth snapshots,
 * owner-fenced forced refresh, and late rejection suspension.
 */

import { describe, expect, it, vi } from "vitest";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import type {
  DesktopSession,
  Owner,
} from "$/platform/ipc/contracts/BackgroundJobContracts";
import {
  CACHED_SESSION_KEYCHAIN_KEY,
  makeAuthHarness,
  makeDeferred,
  makeInMemoryKeychain,
  makeOkTokenResponse,
  STORED_REFRESH_KEYCHAIN_KEY,
} from "./registerAuthHandlers.fixtures";
import type {
  AuthTestHarness,
  DeferredHandle,
} from "./registerAuthHandlers.fixtures";

const FUTURE_OFFSET_MS = 60 * 60_000;

function _makeCachedEntries(
  options: Readonly<{ userId: string; expiresAt: number }>,
): Record<string, string> {
  const { userId, expiresAt } = options;
  return {
    [STORED_REFRESH_KEYCHAIN_KEY]: `refresh-${userId}`,
    [CACHED_SESSION_KEYCHAIN_KEY]: JSON.stringify({
      accessToken: `cached-${userId}`,
      accessTokenExpiresAt: expiresAt,
      userId,
      email: `${userId}@example.test`,
    }),
  };
}

function _expectOwner(snapshot: Readonly<DesktopSession>): Owner {
  if (snapshot.kind !== "session") {
    throw new Error(`Expected session snapshot, received ${snapshot.kind}`);
  }
  return snapshot.owner;
}

function _makeGate(): { start: DeferredHandle; done: DeferredHandle } {
  return { start: makeDeferred(), done: makeDeferred() };
}

function _jsonResp(body?: unknown): { ok: boolean; json: () => Promise<unknown> } {
  return { ok: body !== undefined, json: async () => { return body; } };
}

function _signIn(
  options: Readonly<{ invoke: AuthTestHarness["invoke"]; userId: string }>,
): Promise<(typeof AuthContracts.signIn)["__response"]> {
  return options.invoke(AuthContracts.signIn, {
    email: `${options.userId}@example.test`,
    password: "secret",
  });
}

describe("registerAuthHandlers job auth fencing", () => {
  it("preserves offline-cached mode on repeated getSession lookups and snapshot", async () => {
    const expiresAt = Date.now() + FUTURE_OFFSET_MS;
    const { fetchFn, invoke, jobAuth } = makeAuthHarness({
      keychainEntries: _makeCachedEntries({ userId: "user-1", expiresAt }),
      tokenResponse: { ok: false },
    });

    expect((await invoke(AuthContracts.getSession, {})).session?.mode).toBe("offline-cached");
    expect((await invoke(AuthContracts.getSession, {})).session?.mode).toBe("offline-cached");
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(jobAuth.snapshot()).toEqual({
      kind: "session",
      owner: { userId: "user-1", generation: 0 },
      mode: "offline-cached",
      expiresAt,
    });
  });

  it("hides credentials as transition until onOfflineSessionRestored finishes", async () => {
    const expiresAt = Date.now() + FUTURE_OFFSET_MS;
    const hook = _makeGate();
    const { authState, invoke, jobAuth } = makeAuthHarness({
      keychainEntries: _makeCachedEntries({ userId: "user-1", expiresAt }),
      tokenResponse: { ok: false },
      onOfflineSessionRestored: async () => {
        hook.start.resolve();
        await hook.done.promise;
      },
    });

    expect(jobAuth.snapshot()).toEqual({ kind: "signedOut" });
    const pending = invoke(AuthContracts.getSession, {});
    expect(jobAuth.snapshot()).toEqual({ kind: "transition" });
    await hook.start.promise;
    expect(jobAuth.snapshot()).toEqual({ kind: "transition" });
    expect(authState).toMatchObject({ accessToken: null, user: null, mode: null });
    hook.done.resolve();
    expect((await pending).session?.mode).toBe("offline-cached");
    expect(jobAuth.snapshot()).toEqual({
      kind: "session",
      owner: { userId: "user-1", generation: 0 },
      mode: "offline-cached",
      expiresAt,
    });
  });

  it("coalesces concurrent forced refresh calls for an unexpired cached session", async () => {
    const expiresAt = Date.now() + FUTURE_OFFSET_MS;
    let online = false;
    const refreshExchanges: string[] = [];
    const exchange = _makeGate();
    const events: string[] = [];
    const { invoke, jobAuth, store } = makeAuthHarness({
      keychainEntries: _makeCachedEntries({ userId: "user-1", expiresAt }),
      fetchFn: async (url) => {
        if (!online) {
          return _jsonResp();
        }
        refreshExchanges.push(url);
        exchange.start.resolve();
        await exchange.done.promise;
        return _jsonResp(makeOkTokenResponse({ userId: "user-1", accessToken: "fresh-1" }).body);
      },
      onPrepareAuthenticatedSession: (userId) => { events.push(`prepare:${userId}`); },
      onAuthenticated: (accessToken, userId) => { events.push(`auth:${userId}:${accessToken}`); },
    });

    await invoke(AuthContracts.getSession, {});
    const owner = _expectOwner(jobAuth.snapshot());
    online = true;
    const pending = Promise.all([jobAuth.refresh(owner), jobAuth.refresh(owner)]);
    await exchange.start.promise;
    exchange.done.resolve();

    expect(await pending).toEqual([true, true]);
    expect(refreshExchanges).toHaveLength(1);
    expect(events).toEqual(["prepare:user-1", "auth:user-1:fresh-1"]);
    expect(jobAuth.snapshot()).toMatchObject({ owner, mode: "online" });
    expect((await invoke(AuthContracts.getSession, {})).session?.mode).toBe("online");
    expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("refresh-user-1");
  });

  it("suspends only matching owner and token, recovers once, and keeps 60s threshold", async () => {
    let seq = 0;
    const refreshExchanges: string[] = [];
    const { invoke, jobAuth } = makeAuthHarness({
      fetchFn: async (url) => {
        seq += 1;
        if (url.includes("grant_type=refresh_token")) {
          refreshExchanges.push(url);
        }
        return _jsonResp(makeOkTokenResponse({ userId: "user-1", accessToken: `a-${seq}` }).body);
      },
    });

    await _signIn({ invoke, userId: "user-1" });
    const owner = _expectOwner(jobAuth.snapshot());
    expect(await invoke(AuthContracts.refreshIfNeeded, {})).toEqual({ refreshed: false });
    expect(refreshExchanges).toHaveLength(0);
    jobAuth.suspend(owner, "stale-token");
    jobAuth.suspend({ userId: "user-2", generation: owner.generation }, "a-1");
    jobAuth.suspend({ userId: "user-1", generation: owner.generation + 1 }, "a-1");
    expect(jobAuth.snapshot()).toMatchObject({ owner, mode: "online" });
    jobAuth.suspend(owner, "a-1");
    expect(jobAuth.snapshot()).toMatchObject({ owner, mode: "offline-cached" });
    expect((await invoke(AuthContracts.getSession, {})).session?.mode).toBe("offline-cached");
    const recovered = await Promise.all([jobAuth.refresh(owner), jobAuth.refresh(owner)]);
    expect(recovered).toEqual([true, true]);
    expect(refreshExchanges).toHaveLength(1);
    expect(jobAuth.snapshot()).toMatchObject({ owner, mode: "online" });
    jobAuth.suspend(owner, "a-1");
    expect(jobAuth.snapshot()).toMatchObject({ owner, mode: "online" });
  });

  it("fences refresh before password exchange finishes on A-to-A sign-in without clearing a newer flight", async () => {
    const [refresh1, pw2, refresh2] = [_makeGate(), _makeGate(), _makeGate()];
    let pwCalls = 0;
    let refreshCalls = 0;
    const { authState, invoke, jobAuth } = makeAuthHarness({
      fetchFn: async (url) => {
        if (url.includes("grant_type=password")) {
          pwCalls += 1;
          if (pwCalls === 2) {
            pw2.start.resolve();
            await pw2.done.promise;
          }
          return _jsonResp(makeOkTokenResponse({ userId: "user-a", accessToken: `pw-${pwCalls}` }).body);
        }
        refreshCalls += 1;
        const gate = refreshCalls === 1 ? refresh1 : refresh2;
        gate.start.resolve();
        await gate.done.promise;
        return refreshCalls === 1
          ? _jsonResp()
          : _jsonResp(makeOkTokenResponse({ userId: "user-a", accessToken: `r-${refreshCalls}` }).body);
      },
    });

    await _signIn({ invoke, userId: "user-a" });
    const owner = _expectOwner(jobAuth.snapshot());
    const oldRefresh = jobAuth.refresh(owner);
    await refresh1.start.promise;
    const freshSignIn = _signIn({ invoke, userId: "user-a" });
    await pw2.start.promise;
    expect(jobAuth.snapshot()).toEqual({ kind: "transition" });
    expect(authState).toMatchObject({ accessToken: null, user: null, mode: null });
    pw2.done.resolve();
    await freshSignIn;
    const currentOwner = _expectOwner(jobAuth.snapshot());
    expect(currentOwner.generation).not.toBe(owner.generation);
    const newerRefresh = jobAuth.refresh(currentOwner);
    await refresh2.start.promise;
    refresh1.done.resolve();
    expect(await oldRefresh).toBe(false);
    expect(jobAuth.snapshot()).toMatchObject({ owner: currentOwner, mode: "online" });
    const coalesced = jobAuth.refresh(currentOwner);
    refresh2.done.resolve();
    expect(await Promise.all([newerRefresh, coalesced])).toEqual([true, true]);
    expect(refreshCalls).toBe(2);
    jobAuth.suspend(owner, "pw-1");
    expect(await jobAuth.refresh(owner)).toBe(false);
    expect(jobAuth.snapshot()).toMatchObject({ owner: currentOwner, mode: "online" });
  });

  it("hides credentials before onSignedOut finishes and cancels refresh during preparation", async () => {
    const [prepare, signOut] = [_makeGate(), _makeGate()];
    let prepareCalls = 0;
    const onAuthenticated = vi.fn();
    const { authState, invoke, jobAuth, store } = makeAuthHarness({
      tokenResponse: makeOkTokenResponse({ accessToken: "a-1", userId: "user-a" }),
      onPrepareAuthenticatedSession: async () => {
        prepareCalls += 1;
        if (prepareCalls === 2) {
          prepare.start.resolve();
          await prepare.done.promise;
        }
      },
      onAuthenticated,
      onSignedOut: async () => {
        signOut.start.resolve();
        await signOut.done.promise;
      },
    });

    await _signIn({ invoke, userId: "user-a" });
    const owner = _expectOwner(jobAuth.snapshot());
    const oldRefresh = jobAuth.refresh(owner);
    await prepare.start.promise;
    const signOutPromise = invoke(AuthContracts.signOut, {});
    await signOut.start.promise;
    expect(jobAuth.snapshot()).toEqual({ kind: "transition" });
    expect(authState).toMatchObject({ accessToken: null, user: null, mode: null });
    prepare.done.resolve();
    expect(await oldRefresh).toBe(false);
    signOut.done.resolve();
    await signOutPromise;
    expect(jobAuth.snapshot()).toEqual({ kind: "signedOut" });
    expect(authState.generation).not.toBe(owner.generation);
    expect(onAuthenticated).toHaveBeenCalledTimes(1);
    expect(store.size).toBe(0);
  });

  it("leaves a new user online when a superseded refresh fails and stale suspend fires", async () => {
    const refresh = _makeGate();
    const { invoke, jobAuth } = makeAuthHarness({
      fetchFn: async (url, init) => {
        if (url.includes("grant_type=refresh_token")) {
          refresh.start.resolve();
          await refresh.done.promise;
          return _jsonResp();
        }
        const userId = String(JSON.parse(init.body).email).startsWith("user-a")
          ? "user-a"
          : "user-b";
        return _jsonResp(makeOkTokenResponse({ userId, accessToken: `tok-${userId}` }).body);
      },
    });

    await _signIn({ invoke, userId: "user-a" });
    const ownerA = _expectOwner(jobAuth.snapshot());
    const staleRefresh = jobAuth.refresh(ownerA);
    await refresh.start.promise;
    await _signIn({ invoke, userId: "user-b" });
    const ownerB = _expectOwner(jobAuth.snapshot());
    refresh.done.resolve();
    expect(await staleRefresh).toBe(false);
    jobAuth.suspend(ownerA, "tok-user-a");
    expect(jobAuth.snapshot()).toMatchObject({ owner: ownerB, mode: "online" });
  });

  it.each([
    ["failed exchange", "failed"],
    ["missing refresh token", "missing"],
    ["thrown fetch", "throw-fetch"],
    ["thrown keychain read", "throw-get"],
    ["thrown preparation", "throw-prepare"],
    ["failed keychain persistence", "throw-set"],
    ["mismatched user", "mismatch"],
  ] as const)("downgrades an unexpired online session to offline-cached on %s", async (_label, mode) => {
    let prepareCalls = 0;
    let cacheSetCalls = 0;
    const onSignedOut = vi.fn();
    const { keychain, store } = makeInMemoryKeychain({
      onGet: () => {
        if (mode === "throw-get") {
          throw new Error("keychain locked");
        }
      },
      onSet: (key) => {
        if (key === CACHED_SESSION_KEYCHAIN_KEY) {
          cacheSetCalls += 1;
          if (mode === "throw-set" && cacheSetCalls === 2) {
            throw new Error("cache write denied");
          }
        }
      },
    });
    const { authState, invoke, jobAuth } = makeAuthHarness({
      keychain,
      store,
      onSignedOut,
      onPrepareAuthenticatedSession: () => {
        prepareCalls += 1;
        if (mode === "throw-prepare" && prepareCalls === 2) {
          throw new Error("prepare failed");
        }
      },
      fetchFn: async (url) => {
        if (url.includes("grant_type=password")) {
          return _jsonResp(makeOkTokenResponse({ userId: "user-a", accessToken: "a-1" }).body);
        }
        if (mode === "throw-fetch") {
          throw new Error("network down");
        }
        if (mode === "failed") {
          return _jsonResp();
        }
        const userId = mode === "mismatch" ? "user-other" : "user-a";
        return _jsonResp(makeOkTokenResponse({ userId, accessToken: `fresh-${userId}` }).body);
      },
    });

    await _signIn({ invoke, userId: "user-a" });
    const owner = _expectOwner(jobAuth.snapshot());
    if (mode === "missing") {
      store.delete(STORED_REFRESH_KEYCHAIN_KEY);
    }
    expect(await jobAuth.refresh(owner)).toBe(false);
    expect(jobAuth.snapshot()).toMatchObject({ owner, mode: "offline-cached" });
    expect(authState).toMatchObject({ user: { id: "user-a" }, accessToken: { token: "a-1" } });
    expect((await invoke(AuthContracts.getSession, {})).session?.mode).toBe("offline-cached");
    if (mode === "throw-set") {
      expect(store.size).toBe(0);
      expect(onSignedOut).toHaveBeenCalledTimes(1);
    }
  });

  it("commits online recovery when preparation succeeds and best-effort onAuthenticated throws", async () => {
    const expiresAt = Date.now() + FUTURE_OFFSET_MS;
    let online = false;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const onPrepareAuthenticatedSession = vi.fn();
      const onAuthenticated = vi.fn(async () => {
        throw new Error("bootstrap offline");
      });
      const { invoke, jobAuth, store } = makeAuthHarness({
        keychainEntries: _makeCachedEntries({ userId: "user-1", expiresAt }),
        onPrepareAuthenticatedSession,
        onAuthenticated,
        fetchFn: async () => {
          return online
            ? _jsonResp(makeOkTokenResponse({ userId: "user-1", accessToken: "recovered" }).body)
            : _jsonResp();
        },
      });

      await invoke(AuthContracts.getSession, {});
      const owner = _expectOwner(jobAuth.snapshot());
      online = true;
      expect(await jobAuth.refresh(owner)).toBe(true);
      expect(onPrepareAuthenticatedSession).toHaveBeenCalledTimes(1);
      expect(onAuthenticated).toHaveBeenCalledTimes(1);
      expect(jobAuth.snapshot()).toMatchObject({ owner, mode: "online" });
      expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("refresh-user-1");
    } finally {
      errorSpy.mockRestore();
    }
  });
});
