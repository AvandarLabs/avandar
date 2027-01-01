/*
 * Unit tests for desktop auth session mode publication, job auth snapshots,
 * offline restore recovery, rejection suspension, and expiry threshold checks.
 */

import { format } from "node:util";
import { describe, expect, it, vi } from "vitest";
import { AuthContracts } from "$/platform/ipc/contracts/AuthContracts";
import {
  expectSessionOwner,
  makeAuthHarness,
  makeCachedKeychainEntries,
  makeDeferredGate,
  makeInMemoryKeychain,
  makeJsonResponse,
  makeOkTokenResponse,
  signInTestUser,
  STORED_REFRESH_KEYCHAIN_KEY,
} from "./registerAuthHandlers.fixtures";

const FUTURE_OFFSET_MS = 60 * 60_000;
const PRIVATE_SENTINEL = "private-auth-hook-diagnostic-sentinel";

describe("registerAuthHandlers job session publication and recovery", () => {
  it("keeps offline-cached mode across repeated getSession lookups", async () => {
    const expiresAt = Date.now() + FUTURE_OFFSET_MS;
    const { fetchFn, invoke, jobAuth } = makeAuthHarness({
      keychainEntries: makeCachedKeychainEntries({
        userId: "user-1",
        expiresAt,
      }),
      tokenResponse: { ok: false },
    });

    const first = await invoke(AuthContracts.getSession, {});
    const second = await invoke(AuthContracts.getSession, {});
    expect(first.session?.mode).toBe("offline-cached");
    expect(second.session?.mode).toBe("offline-cached");
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(jobAuth.snapshot()).toEqual({
      kind: "session",
      owner: { userId: "user-1", generation: 0 },
      mode: "offline-cached",
      expiresAt,
    });
  });

  it("hides credentials as transition until offline hook finishes", async () => {
    const expiresAt = Date.now() + FUTURE_OFFSET_MS;
    const hook = makeDeferredGate();
    const { authState, invoke, jobAuth } = makeAuthHarness({
      keychainEntries: makeCachedKeychainEntries({
        userId: "user-1",
        expiresAt,
      }),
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
    expect(authState).toMatchObject({
      accessToken: null,
      user: null,
      mode: undefined,
    });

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
    const exchange = makeDeferredGate();
    const events: string[] = [];
    const { invoke, jobAuth, store } = makeAuthHarness({
      keychainEntries: makeCachedKeychainEntries({
        userId: "user-1",
        expiresAt,
      }),
      fetchFn: async (url) => {
        if (!online) {
          return makeJsonResponse();
        }
        refreshExchanges.push(url);
        exchange.start.resolve();
        await exchange.done.promise;
        return makeJsonResponse(
          makeOkTokenResponse({
            userId: "user-1",
            accessToken: "fresh-1",
          }).body,
        );
      },
      onPrepareAuthenticatedSession: (userId) => {
        events.push(`prepare:${userId}`);
      },
      onAuthenticated: (accessToken, userId) => {
        events.push(`auth:${userId}:${accessToken}`);
      },
    });

    await invoke(AuthContracts.getSession, {});
    const owner = expectSessionOwner(jobAuth.snapshot());
    online = true;
    const pending = Promise.all([
      jobAuth.refresh(owner),
      jobAuth.refresh(owner),
    ]);
    await exchange.start.promise;
    exchange.done.resolve();

    expect(await pending).toEqual([true, true]);
    expect(refreshExchanges).toHaveLength(1);
    expect(events).toEqual(["prepare:user-1", "auth:user-1:fresh-1"]);
    expect(jobAuth.snapshot()).toMatchObject({ owner, mode: "online" });
    expect((await invoke(AuthContracts.getSession, {})).session?.mode).toBe(
      "online",
    );
    expect(store.get(STORED_REFRESH_KEYCHAIN_KEY)).toBe("refresh-user-1");
  });

  it("suspends only matching owner and token, then recovers once", async () => {
    let seq = 0;
    const refreshExchanges: string[] = [];
    const { invoke, jobAuth } = makeAuthHarness({
      fetchFn: async (url) => {
        seq += 1;
        if (url.includes("grant_type=refresh_token")) {
          refreshExchanges.push(url);
        }
        return makeJsonResponse(
          makeOkTokenResponse({
            userId: "user-1",
            accessToken: `a-${seq}`,
          }).body,
        );
      },
    });

    await signInTestUser({ invoke, userId: "user-1" });
    const owner = expectSessionOwner(jobAuth.snapshot());

    jobAuth.suspend(owner, "stale-token");
    jobAuth.suspend({ userId: "user-2", generation: owner.generation }, "a-1");
    jobAuth.suspend(
      { userId: "user-1", generation: owner.generation + 1 },
      "a-1",
    );
    expect(jobAuth.snapshot()).toMatchObject({ owner, mode: "online" });

    jobAuth.suspend(owner, "a-1");
    expect(jobAuth.snapshot()).toMatchObject({ owner, mode: "offline-cached" });
    expect((await invoke(AuthContracts.getSession, {})).session?.mode).toBe(
      "offline-cached",
    );

    const recovered = await Promise.all([
      jobAuth.refresh(owner),
      jobAuth.refresh(owner),
    ]);
    expect(recovered).toEqual([true, true]);
    expect(refreshExchanges).toHaveLength(1);
    expect(jobAuth.snapshot()).toMatchObject({ owner, mode: "online" });

    jobAuth.suspend(owner, "a-1");
    expect(jobAuth.snapshot()).toMatchObject({ owner, mode: "online" });
  });

  it("keeps the 60,000 ms expiry threshold for ordinary refreshIfNeeded", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-01-01T00:00:00.000Z"));
      const refreshExchanges: string[] = [];
      let seq = 0;
      const { invoke, jobAuth } = makeAuthHarness({
        fetchFn: async (url) => {
          seq += 1;
          if (url.includes("grant_type=refresh_token")) {
            refreshExchanges.push(url);
          }
          return makeJsonResponse(
            makeOkTokenResponse({
              userId: "user-1",
              accessToken: `tok-${seq}`,
              expiresIn: 61,
            }).body,
          );
        },
      });

      await signInTestUser({ invoke, userId: "user-1" });
      const owner = expectSessionOwner(jobAuth.snapshot());

      // 61,000 ms remaining is outside the 60,000 ms ordinary threshold.
      expect(await invoke(AuthContracts.refreshIfNeeded, {})).toEqual({
        refreshed: false,
      });
      expect(refreshExchanges).toHaveLength(0);

      // 59,000 ms remaining is inside the 60,000 ms ordinary threshold.
      vi.advanceTimersByTime(2_000);
      expect(await invoke(AuthContracts.refreshIfNeeded, {})).toEqual({
        refreshed: true,
      });
      expect(refreshExchanges).toHaveLength(1);
      expect(jobAuth.snapshot()).toMatchObject({ owner, mode: "online" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("commits online recovery when best-effort onAuthenticated throws", async () => {
    const expiresAt = Date.now() + FUTURE_OFFSET_MS;
    let online = false;
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const onPrepareAuthenticatedSession = vi.fn();
      const onAuthenticated = vi.fn(async () => {
        throw new Error("bootstrap offline");
      });
      const { invoke, jobAuth, store } = makeAuthHarness({
        keychainEntries: makeCachedKeychainEntries({
          userId: "user-1",
          expiresAt,
        }),
        onPrepareAuthenticatedSession,
        onAuthenticated,
        fetchFn: async () => {
          return online
            ? makeJsonResponse(
                makeOkTokenResponse({
                  userId: "user-1",
                  accessToken: "recovered",
                }).body,
              )
            : makeJsonResponse();
        },
      });

      await invoke(AuthContracts.getSession, {});
      const owner = expectSessionOwner(jobAuth.snapshot());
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

  it("emits fixed safe diagnostics without leaking sentinels from auth hooks", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map(
      (method) => {
        return vi.spyOn(console, method).mockImplementation(() => {});
      },
    );
    try {
      const expiresAt = Date.now() + FUTURE_OFFSET_MS;
      const okRefresh = async () => {
        return makeJsonResponse(
          makeOkTokenResponse({
            userId: "user-1",
            accessToken: "fresh-tok",
          }).body,
        );
      };

      // 1) onAuthenticated throws during jobAuth.refresh.
      let allowRefresh1 = false;
      const h1 = makeAuthHarness({
        keychainEntries: makeCachedKeychainEntries({
          userId: "user-1",
          expiresAt,
        }),
        onAuthenticated: () => {
          throw new Error(`auth:${PRIVATE_SENTINEL}`);
        },
        fetchFn: async () => {
          return allowRefresh1 ? okRefresh() : makeJsonResponse();
        },
      });
      await h1.invoke(AuthContracts.getSession, {});
      allowRefresh1 = true;
      const owner1 = expectSessionOwner(h1.jobAuth.snapshot());
      expect(await h1.jobAuth.refresh(owner1)).toBe(true);

      // 2) Keychain persist fails + rollback onSignedOut throws during refresh.
      let allowRefresh2 = false;
      const kc2 = makeInMemoryKeychain({
        initialEntries: makeCachedKeychainEntries({
          userId: "user-1",
          expiresAt,
        }),
        onSet: () => {
          throw new Error(`keychain:${PRIVATE_SENTINEL}`);
        },
      });
      const h2 = makeAuthHarness({
        keychain: kc2.keychain,
        store: kc2.store,
        onSignedOut: () => {
          throw new Error(`rollback:${PRIVATE_SENTINEL}`);
        },
        fetchFn: async () => {
          return allowRefresh2 ? okRefresh() : makeJsonResponse();
        },
      });
      await h2.invoke(AuthContracts.getSession, {});
      allowRefresh2 = true;
      const owner2 = expectSessionOwner(h2.jobAuth.snapshot());
      expect(await h2.jobAuth.refresh(owner2)).toBe(false);

      // 3) onOfflineSessionRestored throws during offline getSession restore.
      const h3 = makeAuthHarness({
        keychainEntries: makeCachedKeychainEntries({
          userId: "user-1",
          expiresAt,
        }),
        tokenResponse: { ok: false },
        onOfflineSessionRestored: () => {
          throw new Error(`offline:${PRIVATE_SENTINEL}`);
        },
      });
      expect(await h3.invoke(AuthContracts.getSession, {})).toEqual({
        session: null,
      });

      const logs = spies
        .flatMap((spy) => {
          return spy.mock.calls.map((call) => {
            return format(...call);
          });
        })
        .join("\n");
      expect(logs).not.toContain(PRIVATE_SENTINEL);
      expect(logs).toContain("[auth] onAuthenticated hook failed");
      expect(logs).toContain("[auth] rollback onSignedOut failed");
      expect(logs).toContain("[auth] onOfflineSessionRestored hook failed");
    } finally {
      spies.forEach((spy) => {
        spy.mockRestore();
      });
    }
  });
});
