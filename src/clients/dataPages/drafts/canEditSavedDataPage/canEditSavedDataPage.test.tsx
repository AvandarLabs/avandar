/** Exercises the saved page checks with independently timed responses. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { canEditSavedDataPage } from "./canEditSavedDataPage";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

type AuthListener = (event: AuthChangeEvent, session: Session | null) => void;

const PAGE_ID = "page-a" as DataPage.Id;
const FIRST_ACCOUNT = "account-a";
const SECOND_ACCOUNT = "account-b";

const mocks = vi.hoisted(() => {
  return {
    accountId: "",
    rpc: vi.fn<(name: string) => Promise<boolean>>(),
    authListeners: new Set<AuthListener>(),
  };
});

vi.mock("$/platform/isDesktop", () => {
  return {
    isDesktop: () => {
      return true;
    },
  };
});

vi.mock("$/ServerApiClient/createServerApiClient", () => {
  return {
    createServerApiClient: () => {
      return { rpc: mocks.rpc };
    },
  };
});

vi.mock("@/clients/AuthClient/AuthClient", () => {
  return {
    AuthClient: {
      getCurrentSession: async () => {
        return _session();
      },
      onAuthStateChange: (listener: AuthListener) => {
        mocks.authListeners.add(listener);
        return {
          unsubscribe: () => {
            mocks.authListeners.delete(listener);
          },
        };
      },
    },
  };
});

vi.mock("@/clients/UserClient", () => {
  return {
    UserClient: {
      canAccessResource: async () => {
        return true;
      },
    },
  };
});

vi.mock("../DataPageDraftClient/DataPageDraftClient", () => {
  return {
    DataPageDraftClient: {
      hasDraft: async () => {
        return true;
      },
      isCreatedLocally: async () => {
        return false;
      },
    },
  };
});

function _session(): Session {
  return createPartialDoubleForTest({ user: { id: mocks.accountId } });
}

function _selectAccount(accountId: string): void {
  mocks.accountId = accountId;
  mocks.authListeners.forEach((listener) => {
    listener("SIGNED_IN", _session());
  });
}

function _startChecks() {
  const page = Promise.withResolvers<boolean>();
  const draft = Promise.withResolvers<boolean>();
  mocks.rpc.mockImplementation((name) => {
    return name === "util__auth_user_may_select_data_page"
      ? page.promise
      : draft.promise;
  });
  const result = vi.fn();
  const opening = canEditSavedDataPage(PAGE_ID);
  void opening.then(result, () => {});
  return { page, draft, opening, result };
}

function _openOffline(): ReturnType<typeof canEditSavedDataPage> {
  mocks.rpc.mockRejectedValue(new Error("Connection unavailable"));
  return canEditSavedDataPage(PAGE_ID);
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  mocks.accountId = FIRST_ACCOUNT;
  mocks.authListeners.clear();
  mocks.rpc.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

it.each([
  ["page then draft together", true, true, 0],
  ["draft then page together", true, false, 0],
  ["page then draft together, reversed responses", false, false, 0],
  ["draft then page together, reversed responses", false, true, 0],
  ["page then draft 15 ms apart", true, true, 15],
  ["draft then page 15 ms apart", true, false, 15],
  ["page then draft 15 ms apart, reversed responses", false, false, 15],
  ["draft then page 15 ms apart, reversed responses", false, true, 15],
] as const)(
  "resolves the two saved page checks: %s",
  async (_case, pageHasResult, resultFirst, delay) => {
    const { page, draft, result } = _startChecks();
    const [answer, failure] = pageHasResult ? [page, draft] : [draft, page];
    const error = new Error("Connection unavailable");
    await vi.advanceTimersByTimeAsync(0);
    if (resultFirst) {
      answer.resolve(false);
    } else {
      failure.reject(error);
    }
    if (delay > 0) {
      await vi.advanceTimersByTimeAsync(delay);
      if (resultFirst) {
        expect(result).toHaveBeenCalledExactlyOnceWith("draft-denied");
      } else {
        expect(result).not.toHaveBeenCalled();
      }
    }
    if (resultFirst) {
      failure.reject(error);
    } else {
      answer.resolve(false);
    }
    await vi.advanceTimersByTimeAsync(0);
    expect(result).toHaveBeenCalledExactlyOnceWith("draft-denied");
    await expect(_openOffline()).resolves.toBe("draft-denied");
  },
);

it.each(["page", "draft"] as const)(
  "settles a saved page opening after one %s response",
  async (check) => {
    const checks = _startChecks();
    await vi.advanceTimersByTimeAsync(0);
    checks[check].resolve(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(checks.result).toHaveBeenCalledExactlyOnceWith("draft-denied");
    await expect(_openOffline()).resolves.toBe("draft-denied");
  },
);

it("settles a saved page opening four seconds after a failed check", async () => {
  const { page, result } = _startChecks();
  await vi.advanceTimersByTimeAsync(6_000);
  expect(result).not.toHaveBeenCalled();
  page.reject(new Error("Connection unavailable"));
  await vi.advanceTimersByTimeAsync(3_999);
  expect(result).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(result).toHaveBeenCalledExactlyOnceWith(true);
  await expect(_openOffline()).resolves.toBe(true);
});

it("uses the later saved page result on a subsequent opening", async () => {
  const { page, draft, result } = _startChecks();
  await vi.advanceTimersByTimeAsync(0);
  page.reject(new Error("Connection unavailable"));
  setTimeout(() => {
    draft.resolve(false);
  }, 6_000);
  await vi.advanceTimersByTimeAsync(3_999);
  expect(result).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(result).toHaveBeenCalledExactlyOnceWith(true);
  await vi.advanceTimersByTimeAsync(2_000);
  await expect(_openOffline()).resolves.toBe("draft-denied");
});

it("keeps the previous saved page result when only one response is available", async () => {
  mocks.rpc.mockResolvedValue(false);
  await expect(canEditSavedDataPage(PAGE_ID)).resolves.toBe("draft-denied");
  const { page, draft, opening } = _startChecks();
  await vi.advanceTimersByTimeAsync(0);
  page.resolve(true);
  draft.reject(new Error("Connection unavailable"));
  await expect(opening).resolves.toBe("draft-denied");
  await expect(_openOffline()).resolves.toBe("draft-denied");
});

it("reopens a saved page after both checks complete", async () => {
  mocks.rpc.mockResolvedValue(false);
  await expect(canEditSavedDataPage(PAGE_ID)).resolves.toBe("draft-denied");
  const { page, draft, result } = _startChecks();
  await vi.advanceTimersByTimeAsync(0);
  page.resolve(true);
  await vi.advanceTimersByTimeAsync(6_000);
  expect(result).not.toHaveBeenCalled();
  draft.resolve(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(result).toHaveBeenCalledExactlyOnceWith(true);
  await expect(_openOffline()).resolves.toBe(true);
});

it("opens a saved page when both checks fail", async () => {
  await expect(_openOffline()).resolves.toBe(true);
  await expect(_openOffline()).resolves.toBe(true);
});

it("keeps a pending saved page opening tied to its starting account", async () => {
  const { page, draft, opening } = _startChecks();
  await vi.advanceTimersByTimeAsync(0);
  _selectAccount(SECOND_ACCOUNT);
  page.resolve(false);
  draft.resolve(true);
  await expect(opening).rejects.toThrow("account changed");
  await expect(_openOffline()).resolves.toBe(true);
  _selectAccount(FIRST_ACCOUNT);
  await expect(_openOffline()).resolves.toBe(true);
});

it("keeps a later saved page result tied to its starting session", async () => {
  const { page, draft, opening } = _startChecks();
  await vi.advanceTimersByTimeAsync(0);
  page.reject(new Error("Connection unavailable"));
  await vi.advanceTimersByTimeAsync(4_000);
  await expect(opening).resolves.toBe(true);
  _selectAccount(SECOND_ACCOUNT);
  _selectAccount(FIRST_ACCOUNT);
  draft.resolve(false);
  await vi.advanceTimersByTimeAsync(0);
  await expect(_openOffline()).resolves.toBe(true);
});
