/*
 * Unit tests for generation fencing, supersession during sign-in or sign-out,
 * stale flight isolation, and refresh failure downgrades in desktop auth.
 */

import { describe, expect, it, vi } from "vitest";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import {
  CACHED_SESSION_KEYCHAIN_KEY,
  expectSessionOwner,
  getEmailFromAuthRequestBody,
  makeAuthHarness,
  makeDeferredGate,
  makeInMemoryKeychain,
  makeJsonResponse,
  makeOkTokenResponse,
  signInTestUser,
  STORED_REFRESH_KEYCHAIN_KEY,
} from "./registerAuthHandlers.fixtures";

describe("registerAuthHandlers job refresh fencing", () => {
  it("fences refresh before password exchange finishes on A-to-A sign-in", async () => {
    const refresh1 = makeDeferredGate();
    const pw2 = makeDeferredGate();
    const refresh2 = makeDeferredGate();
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
          return makeJsonResponse(
            makeOkTokenResponse({
              userId: "user-a",
              accessToken: `pw-${pwCalls}`,
            }).body,
          );
        }
        refreshCalls += 1;
        const gate = refreshCalls === 1 ? refresh1 : refresh2;
        gate.start.resolve();
        await gate.done.promise;
        return refreshCalls === 1
          ? makeJsonResponse()
          : makeJsonResponse(
              makeOkTokenResponse({
                userId: "user-a",
                accessToken: `r-${refreshCalls}`,
              }).body,
            );
      },
    });

    await signInTestUser({ invoke, userId: "user-a" });
    const owner = expectSessionOwner(jobAuth.snapshot());
    const oldRefresh = jobAuth.refresh(owner);
    await refresh1.start.promise;

    const freshSignIn = signInTestUser({ invoke, userId: "user-a" });
    await pw2.start.promise;
    expect(jobAuth.snapshot()).toEqual({ kind: "transition" });
    expect(authState).toMatchObject({
      accessToken: null,
      user: null,
      mode: undefined,
    });

    pw2.done.resolve();
    await freshSignIn;
    const currentOwner = expectSessionOwner(jobAuth.snapshot());
    expect(currentOwner.generation).not.toBe(owner.generation);

    const newerRefresh = jobAuth.refresh(currentOwner);
    await refresh2.start.promise;
    refresh1.done.resolve();
    expect(await oldRefresh).toBe(false);
    expect(jobAuth.snapshot()).toMatchObject({
      owner: currentOwner,
      mode: "online",
    });

    const coalesced = jobAuth.refresh(currentOwner);
    refresh2.done.resolve();
    expect(await Promise.all([newerRefresh, coalesced])).toEqual([true, true]);
    expect(refreshCalls).toBe(2);

    jobAuth.suspend(owner, "pw-1");
    expect(await jobAuth.refresh(owner)).toBe(false);
    expect(jobAuth.snapshot()).toMatchObject({
      owner: currentOwner,
      mode: "online",
    });
  });

  it("hides credentials before sign-out finishes and cancels refresh in preparation", async () => {
    const prepare = makeDeferredGate();
    const signOut = makeDeferredGate();
    let prepareCalls = 0;
    const onAuthenticated = vi.fn();
    const { authState, invoke, jobAuth, store } = makeAuthHarness({
      tokenResponse: makeOkTokenResponse({
        accessToken: "a-1",
        userId: "user-a",
      }),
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

    await signInTestUser({ invoke, userId: "user-a" });
    const owner = expectSessionOwner(jobAuth.snapshot());
    const oldRefresh = jobAuth.refresh(owner);
    await prepare.start.promise;

    const signOutPromise = invoke(AuthContracts.signOut, {});
    await signOut.start.promise;
    expect(jobAuth.snapshot()).toEqual({ kind: "transition" });
    expect(authState).toMatchObject({
      accessToken: null,
      user: null,
      mode: undefined,
    });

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
    const refresh = makeDeferredGate();
    const { invoke, jobAuth } = makeAuthHarness({
      fetchFn: async (url, init) => {
        if (url.includes("grant_type=refresh_token")) {
          refresh.start.resolve();
          await refresh.done.promise;
          return makeJsonResponse();
        }
        const email = getEmailFromAuthRequestBody(init.body);
        const userId = email.startsWith("user-a") ? "user-a" : "user-b";
        return makeJsonResponse(
          makeOkTokenResponse({ userId, accessToken: `tok-${userId}` }).body,
        );
      },
    });

    await signInTestUser({ invoke, userId: "user-a" });
    const ownerA = expectSessionOwner(jobAuth.snapshot());
    const staleRefresh = jobAuth.refresh(ownerA);
    await refresh.start.promise;

    await signInTestUser({ invoke, userId: "user-b" });
    const ownerB = expectSessionOwner(jobAuth.snapshot());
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
  ] as const)(
    "downgrades an unexpired online session to offline-cached on %s",
    async (_label, mode) => {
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
            return makeJsonResponse(
              makeOkTokenResponse({
                userId: "user-a",
                accessToken: "a-1",
              }).body,
            );
          }
          if (mode === "throw-fetch") {
            throw new Error("network down");
          }
          if (mode === "failed") {
            return makeJsonResponse();
          }
          const userId = mode === "mismatch" ? "user-other" : "user-a";
          return makeJsonResponse(
            makeOkTokenResponse({
              userId,
              accessToken: `fresh-${userId}`,
            }).body,
          );
        },
      });

      await signInTestUser({ invoke, userId: "user-a" });
      const owner = expectSessionOwner(jobAuth.snapshot());
      if (mode === "missing") {
        store.delete(STORED_REFRESH_KEYCHAIN_KEY);
      }
      expect(await jobAuth.refresh(owner)).toBe(false);
      expect(jobAuth.snapshot()).toMatchObject({
        owner,
        mode: "offline-cached",
      });
      expect(authState).toMatchObject({
        user: { id: "user-a" },
        accessToken: { token: "a-1" },
      });
      expect((await invoke(AuthContracts.getSession, {})).session?.mode).toBe(
        "offline-cached",
      );
      if (mode === "throw-set") {
        expect(store.size).toBe(0);
        expect(onSignedOut).toHaveBeenCalledTimes(1);
      }
    },
  );
});
