import { act, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  checkSavedPageAccess,
  emitSavedPageAuth,
} from "./savedPageAccessFixture";
import {
  mocks,
  OTHER_ACCOUNT_ID,
  draftFixtureState,
  openSavedPage,
  DATA_PAGE_ID,
  USER_ID,
  DataPageDraftClient,
  DataPageAccessDenials,
  makeSession,
} from "./savedPageOpeningFixture";
import type { User } from "$/models/User/User";
import type { Session } from "@supabase/supabase-js";

it("keeps the previous account's denial when a new account passes a stale route's live check", async () => {
  const { router } = await openSavedPage();
  await screen.findByRole("textbox", { name: "Page title" });
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards",
      params: { workspaceSlug: "acme" },
    });
  });
  mocks.canAccess.mockResolvedValue(false);
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards/edit/$dataPageId",
      params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID },
    });
  });
  await screen.findByText("Viewer destination");
  const key = `avandar:data-page-access-denied:${USER_ID}:${DATA_PAGE_ID}`;
  expect(localStorage.getItem(key)).not.toBeNull();
  mocks.accountId = OTHER_ACCOUNT_ID;
  draftFixtureState.announceAccount();
  mocks.canAccess.mockResolvedValue(true);
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards/edit/$dataPageId",
      params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID },
    });
  });
  expect(
    DataPageAccessDenials.has({
      accountId: USER_ID as User.Id,
      dataPageId: DATA_PAGE_ID,
    }),
  ).toBe(true);
});

it.each([USER_ID, undefined])(
  "records the active account's denial despite route account %s",
  async (routeAccountId) => {
    mocks.accountId = OTHER_ACCOUNT_ID;
    await DataPageDraftClient.hasDraft({ dataPageId: DATA_PAGE_ID });
    await DataPageDraftClient.getDraft({ dataPageId: DATA_PAGE_ID });
    mocks.canAccess.mockResolvedValue(false);
    await expect(checkSavedPageAccess(routeAccountId)).rejects.toMatchObject({
      options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" },
    });
    expect(
      localStorage.getItem(
        `avandar:data-page-access-denied:${OTHER_ACCOUNT_ID}:${DATA_PAGE_ID}`,
      ),
    ).not.toBeNull();
    expect(
      localStorage.getItem(
        `avandar:data-page-access-denied:${USER_ID}:${DATA_PAGE_ID}`,
      ),
    ).toBeNull();
    draftFixtureState.offline = true;
    mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
    const reads = draftFixtureState.requests.length;
    await expect(checkSavedPageAccess(OTHER_ACCOUNT_ID)).rejects.toMatchObject({
      options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" },
    });
    expect(draftFixtureState.requests).toHaveLength(reads);
  },
);

it.each([USER_ID, undefined])(
  "checks the active account's offline denial despite route account %s",
  async (routeAccountId) => {
    mocks.accountId = OTHER_ACCOUNT_ID;
    await DataPageDraftClient.hasDraft({ dataPageId: DATA_PAGE_ID });
    await DataPageDraftClient.getDraft({ dataPageId: DATA_PAGE_ID });
    mocks.canAccess.mockResolvedValue(false);
    await expect(checkSavedPageAccess(OTHER_ACCOUNT_ID)).rejects.toMatchObject({
      options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" },
    });
    draftFixtureState.offline = true;
    mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
    const reads = draftFixtureState.requests.length;
    await expect(checkSavedPageAccess(routeAccountId)).rejects.toMatchObject({
      options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" },
    });
    expect(draftFixtureState.requests).toHaveLength(reads);
  },
);

it("does not use a stale route account's denial for the active account's offline cache", async () => {
  mocks.canAccess.mockResolvedValue(false);
  await expect(checkSavedPageAccess(USER_ID)).rejects.toMatchObject({
    options: { to: "/$workspaceSlug/dashboards/preview/$dataPageId" },
  });
  mocks.accountId = OTHER_ACCOUNT_ID;
  draftFixtureState.announceAccount();
  await DataPageDraftClient.hasDraft({ dataPageId: DATA_PAGE_ID });
  await DataPageDraftClient.getDraft({ dataPageId: DATA_PAGE_ID });
  draftFixtureState.offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  await expect(checkSavedPageAccess(USER_ID)).resolves.toBeUndefined();
  expect(
    DataPageAccessDenials.has({
      accountId: USER_ID as User.Id,
      dataPageId: DATA_PAGE_ID,
    }),
  ).toBe(true);
});

it("refuses an unbound access check before reading any cached draft", async () => {
  mocks.getCurrentSession.mockResolvedValue(undefined);
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  vi.mocked(DataPageDraftClient.hasDraft).mockResolvedValue(true);
  await expect(checkSavedPageAccess(undefined)).rejects.toThrow("account");
  expect(mocks.canAccess).not.toHaveBeenCalled();
  expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
});

it.each(
  ["allow", "deny", "unavailable"].flatMap((outcome) => {
    return [
      { outcome, notify: true },
      { outcome, notify: false },
    ];
  }),
)(
  "rejects an account change during the live $outcome without cached fallback (notification: $notify)",
  async ({ outcome, notify }) => {
    const pending = Promise.withResolvers<boolean>();
    mocks.canAccess.mockReturnValueOnce(pending.promise);
    const checking = checkSavedPageAccess(USER_ID);
    const rejected = expect(checking).rejects.toThrow("account changed");
    await waitFor(() => {
      return expect(mocks.canAccess).toHaveBeenCalledOnce();
    });
    if (notify) {
      emitSavedPageAuth({ event: "SIGNED_IN", accountId: OTHER_ACCOUNT_ID });
    } else {
      mocks.accountId = OTHER_ACCOUNT_ID;
    }
    if (outcome === "unavailable") {
      pending.reject(new Error("Access unavailable"));
    } else {
      pending.resolve(outcome === "allow");
    }
    await rejected;
    expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    expect(mocks.authListeners.size).toBe(0);
  },
);

it("rejects account changes while its initial access session is being read", async () => {
  const pending = Promise.withResolvers<Session | undefined>();
  mocks.getCurrentSession.mockReturnValueOnce(pending.promise);
  const checking = checkSavedPageAccess(USER_ID);
  const rejected = expect(checking).rejects.toThrow("account changed");
  await waitFor(() => {
    return expect(mocks.getCurrentSession).toHaveBeenCalledOnce();
  });
  emitSavedPageAuth({ event: "SIGNED_IN", accountId: OTHER_ACCOUNT_ID });
  pending.resolve({
    ...makeSession(),
    user: { ...makeSession().user, id: OTHER_ACCOUNT_ID },
  });
  await rejected;
  expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
  expect(mocks.authListeners.size).toBe(0);
});

it("rejects a cached access proof completed after its account changed", async () => {
  const pending = Promise.withResolvers<boolean>();
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  vi.mocked(DataPageDraftClient.hasDraft).mockReturnValueOnce(pending.promise);
  const checking = checkSavedPageAccess(USER_ID);
  const rejected = expect(checking).rejects.toThrow("account changed");
  await waitFor(() => {
    return expect(DataPageDraftClient.hasDraft).toHaveBeenCalledOnce();
  });
  emitSavedPageAuth({ event: "SIGNED_IN", accountId: OTHER_ACCOUNT_ID });
  pending.resolve(true);
  await rejected;
  expect(mocks.authListeners.size).toBe(0);
});
