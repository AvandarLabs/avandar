import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import {
  DataPageDocument,
  DataPageDraftClient,
  draftFixtureState,
  mocks,
  openSavedPage,
  OTHER_ACCOUNT_ID,
  USER_ID,
} from "./savedPageOpeningFixture";
import type { DataPage } from "$/models/DataPage/DataPage";

type SavedPageRouter = Awaited<ReturnType<typeof openSavedPage>>["router"];
type OpenedPage = { router: SavedPageRouter; dataPageId: DataPage.Id };

function _preferredReads(): string[] {
  return draftFixtureState.requests.flatMap(({ url, method }) => {
    return method === "GET" &&
      url.searchParams.get("select")?.includes("data_pages(page_type)")
      ? [url.href]
      : [];
  });
}

async function _openAndSave(): Promise<OpenedPage> {
  const dataPageId = crypto.randomUUID() as DataPage.Id;
  const { router } = await openSavedPage({ dataPageId });
  const title = await screen.findByRole("textbox", { name: "Page title" });
  expect(title).toHaveValue("Meals");
  fireEvent.change(title, { target: { value: "Revised meals" } });
  await act(async () => {
    await expect(mocks.session!.saving.saveNow()).resolves.toEqual({
      status: "saved",
      revision: 2,
    });
  });
  expect(screen.getByText("Saved", { exact: true })).toBeVisible();
  expect(_preferredReads()).toHaveLength(1);
  return { router, dataPageId };
}

async function _goToList(router: SavedPageRouter): Promise<void> {
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards",
      params: { workspaceSlug: "acme" },
    });
  });
  await screen.findByText("Dashboard list");
}

async function _reopenOffline({
  router,
  dataPageId,
}: OpenedPage): Promise<void> {
  draftFixtureState.offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  await act(async () => {
    await router.navigate({
      to: "/$workspaceSlug/dashboards/edit/$dataPageId",
      params: { workspaceSlug: "acme", dataPageId },
    });
  });
}

it("reopens the last confirmed title offline from the exact preferred editor URL", async () => {
  const page = await _openAndSave();
  const [preferredUrl] = _preferredReads();
  await _goToList(page.router);
  await waitFor(() => {
    expect(_preferredReads()).toEqual([preferredUrl, preferredUrl]);
    expect(
      draftFixtureState.cache.get(`Bearer token-${USER_ID}:${preferredUrl}`),
    ).toContain("Revised meals");
  });
  await _reopenOffline(page);
  expect(
    await screen.findByRole("textbox", { name: "Page title" }),
  ).toHaveValue("Revised meals");
  expect(mocks.session!.saving.getSnapshot().revision).toBe(2);
  expect(_preferredReads()).toEqual([preferredUrl, preferredUrl, preferredUrl]);
});

it("dispatches the exact preferred URL before pagehide returns", async () => {
  const { router } = await _openAndSave();
  const [preferredUrl] = _preferredReads();
  act(() => {
    window.dispatchEvent(new Event("pagehide"));
    expect(_preferredReads()).toEqual([preferredUrl, preferredUrl]);
  });
  expect(draftFixtureState.requests.at(-1)).toMatchObject({
    url: new URL(preferredUrl!),
    method: "GET",
    account: `Bearer token-${USER_ID}`,
    keepalive: true,
  });
  await _goToList(router);
  expect(_preferredReads()).toHaveLength(2);
});

it.each(["cached response", "cache miss"])(
  "keeps a confirmed save when the close-time network fails with a %s",
  async (failure) => {
    const page = await _openAndSave();
    const [preferredUrl] = _preferredReads();
    const key = `Bearer token-${USER_ID}:${preferredUrl}`;
    if (failure === "cache miss") {
      await DataPageDraftClient.getDraft({ dataPageId: page.dataPageId });
      // A previous application may have cached the earlier projection.
      const alternate = draftFixtureState.requests.at(-1)!.url;
      draftFixtureState.cache.set(
        `Bearer token-${USER_ID}:${alternate.href}`,
        draftFixtureState.cache.get(key)!,
      );
      draftFixtureState.cache.delete(key);
    }
    draftFixtureState.beforePreferredRead = async () => {
      throw new TypeError("Draft network unavailable");
    };
    const saving = mocks.session!.saving;
    await _goToList(page.router);
    await _reopenOffline(page);
    expect(await screen.findByText("Unavailable offline")).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
    expect(saving.getSnapshot()).toMatchObject({
      status: "saved",
      revision: 2,
    });
    expect(_preferredReads()).toEqual([
      preferredUrl,
      preferredUrl,
      preferredUrl,
    ]);
  },
);

it("pins a delayed close-time refresh to the account that saved the page", async () => {
  const { router, dataPageId } = await _openAndSave();
  const reply = Promise.withResolvers<void>();
  draftFixtureState.beforePreferredRead = () => {
    return reply.promise;
  };
  try {
    await _goToList(router);
    const [preferredUrl] = _preferredReads();
    await waitFor(() => {
      expect(_preferredReads()).toEqual([preferredUrl, preferredUrl]);
    });
    mocks.accountId = OTHER_ACCOUNT_ID;
    draftFixtureState.announceAccount();
    draftFixtureState.documentJson = {
      ...DataPageDocument.makeEmpty(),
      header: { title: "Second account page" },
    };
    draftFixtureState.beforePreferredRead = undefined;
    await DataPageDraftClient.getDraft({
      dataPageId,
      includePageType: true,
    });
    reply.resolve();
    const firstAccountKey = `Bearer token-${USER_ID}:${preferredUrl}`;
    const secondAccountKey = `Bearer token-${OTHER_ACCOUNT_ID}:${preferredUrl}`;
    await waitFor(() => {
      expect(draftFixtureState.cache.get(firstAccountKey)).toContain(
        "Revised meals",
      );
      expect(draftFixtureState.cache.get(secondAccountKey)).toContain(
        "Second account page",
      );
    });
  } finally {
    reply.resolve();
  }
});
