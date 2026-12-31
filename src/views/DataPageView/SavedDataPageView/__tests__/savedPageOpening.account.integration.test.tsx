import { waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  checkSavedPageAccess,
  emitSavedPageAuth,
} from "./savedPageAccessFixture";
import {
  mocks,
  OTHER_ACCOUNT_ID,
  draftFixtureState,
  DATA_PAGE_ID,
  USER_ID,
  DataPageDraftClient,
  DataPageAccessDenials,
  makeSession,
} from "./savedPageOpeningFixture";
import type { User } from "$/models/User/User";
import type { Session } from "@supabase/supabase-js";

it("rejects a pending access proof after sign-out and sign-in by the same account", async () => {
  const pending = Promise.withResolvers<boolean>();
  mocks.canAccess.mockReturnValueOnce(pending.promise);
  const checking = checkSavedPageAccess(USER_ID);
  const rejected = expect(checking).rejects.toThrow("account changed");
  await waitFor(() => {
    return expect(mocks.canAccess).toHaveBeenCalledOnce();
  });
  emitSavedPageAuth({ event: "SIGNED_OUT", accountId: undefined });
  emitSavedPageAuth({ event: "SIGNED_IN", accountId: USER_ID });
  pending.resolve(true);
  await rejected;
  expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
  expect(mocks.authListeners.size).toBe(0);
});

it.each(["session", "permission", "cache"])(
  "keeps same-account token refresh valid during the %s access check",
  async (boundary) => {
    const pending = Promise.withResolvers<boolean>();
    const sessionRead = Promise.withResolvers<Session | undefined>();
    if (boundary === "session") {
      mocks.getCurrentSession.mockReturnValueOnce(sessionRead.promise);
    } else if (boundary === "permission") {
      mocks.canAccess.mockReturnValueOnce(pending.promise);
    } else {
      mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
      vi.mocked(DataPageDraftClient.hasDraft).mockReturnValueOnce(
        pending.promise,
      );
    }
    const checking = checkSavedPageAccess(USER_ID);
    await waitFor(() => {
      if (boundary === "session") {
        expect(mocks.getCurrentSession).toHaveBeenCalledOnce();
      } else if (boundary === "permission") {
        expect(mocks.canAccess).toHaveBeenCalledOnce();
      } else {
        expect(DataPageDraftClient.hasDraft).toHaveBeenCalledOnce();
      }
    });
    emitSavedPageAuth({ event: "TOKEN_REFRESHED", accountId: USER_ID });
    sessionRead.resolve(makeSession("refreshed-token"));
    pending.resolve(true);
    await expect(checking).resolves.toBeUndefined();
    expect(mocks.authListeners.size).toBe(0);
  },
);

it("clears the active account's denial after live allowance despite stale route context", async () => {
  mocks.accountId = OTHER_ACCOUNT_ID;
  await DataPageDraftClient.hasDraft({ dataPageId: DATA_PAGE_ID });
  await DataPageDraftClient.getDraft({ dataPageId: DATA_PAGE_ID });
  mocks.canAccess.mockResolvedValue(false);
  await expect(checkSavedPageAccess(OTHER_ACCOUNT_ID)).rejects.toMatchObject({
    options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" },
  });
  mocks.canAccess.mockResolvedValue(true);
  await expect(checkSavedPageAccess(USER_ID)).resolves.toBeUndefined();
  expect(
    DataPageAccessDenials.has({
      accountId: OTHER_ACCOUNT_ID as User.Id,
      dataPageId: DATA_PAGE_ID,
    }),
  ).toBe(false);
  draftFixtureState.offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  await expect(checkSavedPageAccess(USER_ID)).resolves.toBeUndefined();
});

it("rejects local creation proof completed after the authenticated account changes", async () => {
  const pending = Promise.withResolvers<boolean>();
  mocks.canAccess.mockResolvedValue(false);
  vi.mocked(DataPageDraftClient.isCreatedLocally).mockReturnValueOnce(
    pending.promise,
  );
  const checking = checkSavedPageAccess(USER_ID);
  const rejected = expect(checking).rejects.toThrow("account changed");
  await waitFor(() => {
    return expect(DataPageDraftClient.isCreatedLocally).toHaveBeenCalledOnce();
  });
  emitSavedPageAuth({ event: "SIGNED_IN", accountId: OTHER_ACCOUNT_ID });
  pending.resolve(true);
  await rejected;
  expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
  expect(localStorage.length).toBe(0);
  expect(mocks.authListeners.size).toBe(0);
});

it("keeps a newer live denial ahead of an already pending cached access proof", async () => {
  const pending = Promise.withResolvers<boolean>();
  mocks.canAccess.mockRejectedValueOnce(new Error("Access unavailable"));
  vi.mocked(DataPageDraftClient.hasDraft).mockReturnValueOnce(pending.promise);
  const checking = checkSavedPageAccess(USER_ID);
  const rejected = expect(checking).rejects.toMatchObject({
    options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" },
  });
  await waitFor(() => {
    return expect(DataPageDraftClient.hasDraft).toHaveBeenCalledOnce();
  });
  mocks.canAccess.mockResolvedValue(false);
  await expect(checkSavedPageAccess(USER_ID)).rejects.toMatchObject({
    options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" },
  });
  pending.resolve(true);
  await rejected;
  expect(
    localStorage.getItem(
      `avandar:data-page-access-denied:${USER_ID}:${DATA_PAGE_ID}`,
    ),
  ).not.toBeNull();
  expect(mocks.authListeners.size).toBe(0);
});

it.each([false, true])(
  "keeps a newer denial when an earlier allow finishes auth revalidation (prior denial: %s)",
  async (priorDenial) => {
    await DataPageDraftClient.hasDraft({ dataPageId: DATA_PAGE_ID });
    await DataPageDraftClient.getDraft({ dataPageId: DATA_PAGE_ID });
    if (priorDenial) {
      mocks.canAccess.mockResolvedValueOnce(false);
      await expect(checkSavedPageAccess(USER_ID)).rejects.toMatchObject({
        options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" },
      });
    }
    const revalidation = Promise.withResolvers<Session | undefined>();
    mocks.getCurrentSession
      .mockClear()
      .mockResolvedValueOnce(makeSession())
      .mockReturnValueOnce(revalidation.promise);
    mocks.canAccess.mockResolvedValueOnce(true);
    const earlier = checkSavedPageAccess(USER_ID).then(
      () => {
        return false;
      },
      () => {
        return true;
      },
    );
    await waitFor(() => {
      return expect(mocks.getCurrentSession).toHaveBeenCalledTimes(2);
    });
    mocks.canAccess.mockResolvedValueOnce(false);
    await expect(checkSavedPageAccess(USER_ID)).rejects.toMatchObject({
      options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" },
    });
    revalidation.resolve(makeSession());
    const earlierWasBlocked = await earlier;

    draftFixtureState.offline = true;
    mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
    const reads = draftFixtureState.requests.length;
    await expect(checkSavedPageAccess(USER_ID)).rejects.toMatchObject({
      options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" },
    });
    expect(earlierWasBlocked).toBe(true);
    expect(draftFixtureState.requests).toHaveLength(reads);

    mocks.canAccess.mockResolvedValueOnce(true);
    await expect(checkSavedPageAccess(USER_ID)).resolves.toBeUndefined();
    await expect(checkSavedPageAccess(USER_ID)).resolves.toBeUndefined();
  },
);
