import { act, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  mocks,
  PAGE,
  OLD_CONFIG,
  draftFixtureState,
  openSavedPage,
  DataPageSaveOrder,
  DATA_PAGE_ID,
  USER_ID,
  DataPageDraftClient,
} from "./savedPageOpeningFixture";

vi.mock(
  import("@/clients/dataPages/pictures/DataPagePictureClient/DataPagePictureClient"),
  async (importOriginal) => {
    const { DataPagePictureClient } = await importOriginal();
    return {
      DataPagePictureClient: {
        ...DataPagePictureClient,
        deleteUnused: async () => {
          return undefined;
        },
      },
    };
  },
);

it("opens a stored draft through the edit route without stealing title focus", async () => {
  await openSavedPage();
  expect(
    await screen.findByRole("textbox", { name: "Page title" }),
  ).toHaveValue("Meals");
  expect(document.activeElement).not.toBe(
    screen.getByRole("textbox", { name: "Page title" }),
  );
  expect(DataPageDraftClient.saveDraft).not.toHaveBeenCalled();
});
it("enables the cover and logo actions when a saved draft opens", async () => {
  await openSavedPage();
  expect(
    await screen.findByRole("button", { name: "Add a cover picture" }),
  ).toBeEnabled();
  expect(screen.getByRole("button", { name: "Add a logo" })).toBeEnabled();
});
it("focuses the end of a copied title only on the initial opening", async () => {
  await openSavedPage({ startInTitle: true });
  const field = await screen.findByRole("textbox", { name: "Page title" });
  expect(document.activeElement).toBe(field);
  expect((field as HTMLTextAreaElement).selectionStart).toBe(5);
});
it.each(["", "enable-data-pages"])(
  "keeps legacy content editable with flags %s",
  async (flag) => {
    vi.stubEnv("VITE_FEATURE_FLAGS", flag);
    draftFixtureState.hasDraft = false;
    mocks.getById.mockResolvedValue({ ...PAGE, config: OLD_CONFIG });
    await openSavedPage();
    expect(await screen.findByText("Legacy editor")).toBeTruthy();
  },
);
it.each([
  ["", true],
  ["", false],
  ["enable-data-pages", false],
])("asks for reload with flags %s and draft %s", async (flag, draft) => {
  vi.stubEnv("VITE_FEATURE_FLAGS", flag);
  draftFixtureState.hasDraft = draft;
  await openSavedPage();
  expect(
    await screen.findByRole("heading", { name: "Reload to open this page" }),
  ).toBeTruthy();
  expect(DataPageDraftClient.saveDraft).not.toHaveBeenCalled();
});
it("reads a newer page without permitting a save", async () => {
  draftFixtureState.documentJson = {
    ...(draftFixtureState.documentJson as object),
    version: 2,
    blocks: [{ type: "future-block", id: "future-id" }],
  };
  await openSavedPage();
  const title = await screen.findByRole("textbox", { name: "Page title" });
  expect(title).toHaveAttribute("readonly");
  expect(
    screen.getByText("This part can't be changed here. It's kept as it is."),
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "Reload to edit" })).toBeTruthy();
  expect(DataPageDraftClient.saveDraft).not.toHaveBeenCalled();
});
it("shows only the reload notice when newer basic parts are unreadable", async () => {
  draftFixtureState.documentJson = { version: 2, header: false };
  await openSavedPage();
  expect(
    await screen.findByRole("heading", { name: "Reload to open this page" }),
  ).toBeTruthy();
  expect(screen.queryByRole("textbox", { name: "Page title" })).toBeNull();
  expect(DataPageDraftClient.saveDraft).not.toHaveBeenCalled();
});
it("names a damaged workspace page without saving it", async () => {
  draftFixtureState.documentJson = { anything: true };
  await openSavedPage();
  expect(
    await screen.findByRole("heading", { name: "We can't open Meals" }),
  ).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "Back to dashboards" }),
  ).toHaveAttribute("href", "/acme/dashboards");
  expect(DataPageDraftClient.saveDraft).not.toHaveBeenCalled();
});
it.each(["enable-data-pages", ""])(
  "opens offline from the distinct cached draft GET requests with flags %s",
  async (flag) => {
    const { router } = await openSavedPage();
    await screen.findByRole("textbox", { name: "Page title" });
    await act(async () => {
      await router.navigate({
        to: "/$workspaceSlug/dashboards",
        params: { workspaceSlug: "acme" },
      });
    });
    draftFixtureState.offline = true;
    vi.stubEnv("VITE_FEATURE_FLAGS", flag);
    mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
    await act(async () => {
      await router.navigate({
        to: "/$workspaceSlug/dashboards/edit/$dataPageId",
        params: { workspaceSlug: "acme", dataPageId: DATA_PAGE_ID },
      });
    });
    if (flag) {
      expect(
        await screen.findByRole("textbox", { name: "Page title" }),
      ).toHaveValue("Meals");
    } else {
      expect(
        await screen.findByRole("heading", {
          name: "Reload to open this page",
        }),
      ).toBeTruthy();
    }
    const reads = draftFixtureState.requests.filter((request) => {
      return request.method === "GET";
    });
    expect(
      new Set(
        reads.map(({ url }) => {
          return url.searchParams.get("select");
        }),
      ),
    ).toEqual(
      new Set([
        "data_page_id",
        "data_page_id,document,revision,updated_at,updated_by,data_pages(page_type)",
      ]),
    );
    reads.forEach(({ url, account }) => {
      expect(url.pathname).toBe("/rest/v1/data_pages__drafts");
      expect(url.searchParams.get("data_page_id")).toBe(`eq.${DATA_PAGE_ID}`);
      expect(account).toBe(`Bearer token-${USER_ID}`);
    });
  },
);
it("keeps the access failure when no cached draft can be read", async () => {
  draftFixtureState.offline = true;
  mocks.canAccess.mockRejectedValue(new Error("Access unavailable"));
  vi.mocked(DataPageDraftClient.hasDraft).mockRejectedValue(
    new Error("No cached draft"),
  );
  await openSavedPage();
  expect(await screen.findByText("Access unavailable")).toBeTruthy();
});
it("redirects a denied editor to the viewer even when a draft exists", async () => {
  mocks.canAccess.mockResolvedValue(false);
  await openSavedPage();
  expect(await screen.findByText("Viewer destination")).toBeTruthy();
  expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
});
it("opens an empty-config public page without an account or legacy hooks", async () => {
  await openSavedPage({ publicViewer: true });
  expect(
    await screen.findByRole("heading", { name: "Reload to open this page" }),
  ).toBeTruthy();
  expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
});
it("waits for an earlier legacy save before reading the row or draft existence", async () => {
  let finish!: () => void;
  const pending = DataPageSaveOrder.enqueueWrite({
    dataPageId: DATA_PAGE_ID,
    write: () => {
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    },
  });
  const opening = openSavedPage();
  await waitFor(() => {
    return expect(mocks.canAccess).toHaveBeenCalled();
  });
  expect(mocks.getById).not.toHaveBeenCalled();
  expect(DataPageDraftClient.hasDraft).not.toHaveBeenCalled();
  finish();
  await pending;
  await opening;
  await screen.findByRole("textbox", { name: "Page title" });
});
