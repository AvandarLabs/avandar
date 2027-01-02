import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { act, screen, waitFor } from "@/test-utils";
import {
  freshCanAccessResourceMock,
  getDraftMock,
  getSessionMock,
  getByIdMock,
  hasDraftMock,
  liveDraftExistsMock,
  hasLivePreviewRowMock,
  isFlagEnabledMock,
  useCurrentUserMock,
  DATA_PAGE_ID,
  ACCOUNT_ID,
  DIFFERENT_ACCOUNT_ID,
  DRAFT_TITLE,
  DRAFT_BODY,
  createDataPage,
  getLoader,
  createLoaderArgs,
  createStoredDraft,
  createDraftDocument,
  renderLoadedRoute,
} from "../../../../../views/DataPageView/DraftReaderView/__tests__/previewRoute.testFixtures";

describe("opening a saved draft at the preview address", () => {
  beforeEach(() => {
    isFlagEnabledMock.mockReturnValue(true);
    getByIdMock.mockResolvedValue({ ...createDataPage(), config: {} });
  });

  it.each(["a new-format page", "a page with old content"])(
    "reads the saved draft for %s",
    async (format) => {
      if (format === "a page with old content") {
        getByIdMock.mockResolvedValue(createDataPage());
      }
      liveDraftExistsMock.mockResolvedValue(true);

      renderLoadedRoute({ data: await getLoader()(createLoaderArgs()) });

      expect(
        await screen.findByRole("heading", { name: DRAFT_TITLE }),
      ).toBeVisible();
      expect(screen.getByText(DRAFT_BODY)).toBeVisible();
      expect(
        screen.getByText(
          "Draft. Only people who can edit this page can see it.",
        ),
      ).toBeVisible();
      expect(screen.getByRole("link", { name: "Edit" })).toHaveAttribute(
        "href",
        `/acme/dashboards/edit/${DATA_PAGE_ID}`,
      );
      expect(screen.queryByTestId("data-page-viewer")).not.toBeInTheDocument();
      expect(getDraftMock).toHaveBeenCalledWith({
        dataPageId: DATA_PAGE_ID,
        expectedAccountId: ACCOUNT_ID,
      });
      expect(hasDraftMock).not.toHaveBeenCalled();
    },
  );

  it("shows only the unpublished message to someone who cannot read the new draft", async () => {
    freshCanAccessResourceMock.mockResolvedValue(false);
    const data = await getLoader()(createLoaderArgs());
    const { container } = renderLoadedRoute({ data });

    expect(
      await screen.findByRole("heading", {
        name: "This page is not published yet",
      }),
    ).toBeVisible();
    expect(
      screen.getByText("It opens here once it is published."),
    ).toBeVisible();
    expect(container).not.toHaveTextContent(createDataPage().name);
    expect(container).not.toHaveTextContent(DRAFT_TITLE);
    expect(container).not.toHaveTextContent(DRAFT_BODY);
    expect(document.title).not.toContain(createDataPage().name);
    expect(document.head).not.toHaveTextContent(createDataPage().name);
    expect(JSON.stringify(data)).not.toContain(createDataPage().name);
    expect(
      screen.queryByRole("link", { name: "Edit" }),
    ).not.toBeInTheDocument();
    expect(getDraftMock).not.toHaveBeenCalled();
  });

  it("reads the web draft when the separate role check hides the edit action", async () => {
    freshCanAccessResourceMock.mockResolvedValue(false);
    liveDraftExistsMock.mockResolvedValue(true);

    renderLoadedRoute({ data: await getLoader()(createLoaderArgs()) });

    expect(
      await screen.findByRole("heading", { name: DRAFT_TITLE }),
    ).toBeVisible();
    expect(
      screen.queryByRole("link", { name: "Edit" }),
    ).not.toBeInTheDocument();
  });

  it.each([true, false])(
    "keeps the reload notice with the flag off when draft readability is %s",
    async (canReadDraft) => {
      isFlagEnabledMock.mockReturnValue(false);
      liveDraftExistsMock.mockResolvedValue(canReadDraft);

      renderLoadedRoute({ data: await getLoader()(createLoaderArgs()) });

      expect(
        screen.getByRole("heading", { name: "Reload to open this page" }),
      ).toBeVisible();
      expect(hasDraftMock).not.toHaveBeenCalled();
      expect(hasLivePreviewRowMock).not.toHaveBeenCalled();
      expect(getDraftMock).not.toHaveBeenCalled();
    },
  );

  it.each([true, false])(
    "keeps the published legacy content when no draft is readable and flag is %s",
    async (flag) => {
      isFlagEnabledMock.mockReturnValue(flag);
      const dataPage = {
        ...createDataPage(),
        visibility: "workspace" as const,
      };
      getByIdMock.mockResolvedValue(dataPage);
      freshCanAccessResourceMock.mockResolvedValue(false);

      renderLoadedRoute({ data: await getLoader()(createLoaderArgs()) });

      expect(await screen.findByTestId("data-page-viewer")).toHaveTextContent(
        dataPage.name,
      );
      expect(getDraftMock).not.toHaveBeenCalled();
    },
  );

  it.each([
    [
      "newer",
      { ...createDraftDocument(), version: DataPageDocument.VERSION + 1 },
      "Reload to open this page",
    ],
    ["invalid", { broken: true }, "We can't open this page"],
  ] as const)(
    "shows the existing notice for a %s draft",
    async (_status, document, title) => {
      liveDraftExistsMock.mockResolvedValue(true);
      getDraftMock.mockResolvedValue(createStoredDraft(document));

      renderLoadedRoute({ data: await getLoader()(createLoaderArgs()) });

      const heading = await screen.findByRole("heading", { name: title });
      expect(heading).toBeVisible();
      expect(heading.closest(".mantine-Paper-root")).toBeInTheDocument();
      expect(screen.queryByText(DRAFT_BODY)).not.toBeInTheDocument();
    },
  );

  it.each([true, false])(
    "returns not found before reading the draft when the flag is %s",
    async (flag) => {
      isFlagEnabledMock.mockReturnValue(flag);
      getByIdMock.mockResolvedValue(undefined);

      await expect(getLoader()(createLoaderArgs())).rejects.toMatchObject({
        isNotFound: true,
      });
      expect(hasDraftMock).not.toHaveBeenCalled();
      expect(getDraftMock).not.toHaveBeenCalled();
    },
  );

  it("focuses the exact linked tile in the reader", async () => {
    liveDraftExistsMock.mockResolvedValue(true);

    renderLoadedRoute({
      data: await getLoader()(createLoaderArgs()),
      tile: "chart-1",
    });

    const tile = await screen.findByText(DRAFT_BODY);
    expect(tile).toHaveAttribute("data-tile-id", "chart-1");
    await waitFor(() => {
      expect(tile).toHaveFocus();
    });
  });

  it("checks the stored draft ID when a view link uses uppercase UUID letters", async () => {
    liveDraftExistsMock.mockResolvedValue(true);
    const args = createLoaderArgs();
    args.params.dataPageId = DATA_PAGE_ID.toUpperCase();

    renderLoadedRoute({ data: await getLoader()(args) });

    expect(
      await screen.findByRole("heading", { name: DRAFT_TITLE }),
    ).toBeVisible();
    expect(getDraftMock).toHaveBeenCalledWith({
      dataPageId: DATA_PAGE_ID,
      expectedAccountId: ACCOUNT_ID,
    });
  });

  it("rechecks the saved draft before showing its prior contents on reopening", async () => {
    liveDraftExistsMock.mockResolvedValue(true);
    const data = await getLoader()(createLoaderArgs());
    const queryClient = new QueryClient();
    const first = renderLoadedRoute({ data, queryClient });
    expect(
      await screen.findByRole("heading", { name: DRAFT_TITLE }),
    ).toBeVisible();
    first.unmount();
    getDraftMock.mockResolvedValue(undefined);
    hasLivePreviewRowMock
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    renderLoadedRoute({ data, queryClient });

    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
    expect(
      await screen.findByRole("heading", {
        name: "This page is not published yet",
      }),
    ).toBeVisible();
    expect(getDraftMock).toHaveBeenCalledTimes(2);
  });

  it("withholds the draft after the opening account changes", async () => {
    liveDraftExistsMock.mockResolvedValue(true);
    const data = await getLoader()(createLoaderArgs());
    useCurrentUserMock.mockReturnValue({ id: DIFFERENT_ACCOUNT_ID });
    getSessionMock.mockResolvedValue({ user: { id: DIFFERENT_ACCOUNT_ID } });

    renderLoadedRoute({ data });

    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
    expect(screen.queryByText(DRAFT_BODY)).not.toBeInTheDocument();
    expect(screen.queryByText(createDataPage().name)).not.toBeInTheDocument();
    expect(getDraftMock).not.toHaveBeenCalled();
  });

  it("shows the page skeleton while checking if the draft can be read", async () => {
    const probe = Promise.withResolvers<boolean>();
    hasLivePreviewRowMock.mockReturnValueOnce(probe.promise);

    renderLoadedRoute({ data: await getLoader()(createLoaderArgs()) });

    expect(
      screen.getByRole("status", { name: "Loading the page" }),
    ).toBeVisible();
    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
    expect(getDraftMock).not.toHaveBeenCalled();

    await act(async () => {
      probe.resolve(false);
    });
    expect(
      await screen.findByRole("heading", {
        name: "This page is not published yet",
      }),
    ).toBeVisible();
  });
});

await vi.hoisted(async () => {
  await import("../../../../../views/DataPageView/DraftReaderView/__tests__/previewRoute.testFixtures");
});
