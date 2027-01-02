import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@/test-utils";
import {
  freshCanAccessResourceMock,
  getDraftMock,
  getByIdMock,
  liveDraftExistsMock,
  hasLivePreviewRowMock,
  isDesktopMock,
  isFlagEnabledMock,
  rpcMock,
  DATA_PAGE_ID,
  ACCOUNT_ID,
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

  it("rechecks draft presence when the first check failed", async () => {
    liveDraftExistsMock.mockResolvedValue(true);
    hasLivePreviewRowMock.mockRejectedValueOnce(
      new Error("Presence could not be checked"),
    );

    const { container } = renderLoadedRoute({
      data: await getLoader()(createLoaderArgs()),
    });
    const preview = within(container);

    expect(
      await preview.findByText("This page couldn't be loaded."),
    ).toBeVisible();
    expect(getDraftMock).not.toHaveBeenCalled();
    fireEvent.click(preview.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("heading", { name: DRAFT_TITLE }),
    ).toBeVisible();
  });

  it("withholds an older cached draft after a live denial between reads", async () => {
    liveDraftExistsMock.mockResolvedValue(true);
    hasLivePreviewRowMock
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(false);

    const { container } = renderLoadedRoute({
      data: await getLoader()(createLoaderArgs()),
    });

    expect(
      await screen.findByRole("heading", {
        name: "This page is not published yet",
      }),
    ).toBeVisible();
    expect(container).not.toHaveTextContent(DRAFT_TITLE);
    expect(container).not.toHaveTextContent(DRAFT_BODY);
    expect(getDraftMock).toHaveBeenCalledOnce();
  });

  it("offers a retry when the cached draft is older than an authorized live revision", async () => {
    liveDraftExistsMock.mockResolvedValue(true);
    hasLivePreviewRowMock
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    const { container } = renderLoadedRoute({
      data: await getLoader()(createLoaderArgs()),
    });
    const preview = within(container);

    expect(
      await preview.findByText("This page couldn't be loaded."),
    ).toBeVisible();
    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
    const current = createDraftDocument();
    current.header.title = "Current draft title";
    getDraftMock.mockResolvedValue({
      ...createStoredDraft(current),
      revision: 2,
    });
    fireEvent.click(preview.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("heading", { name: "Current draft title" }),
    ).toBeVisible();
    expect(hasLivePreviewRowMock).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedAccountId: ACCOUNT_ID,
        target: "draft",
        version: { revision: 2, updatedAt: "2026-12-30T00:00:00Z" },
      }),
    );
  });

  it("withholds a mirrored draft if the role is downgraded after the loader", async () => {
    isDesktopMock.mockReturnValue(true);
    liveDraftExistsMock.mockResolvedValue(true);
    const data = await getLoader()(createLoaderArgs());
    freshCanAccessResourceMock.mockResolvedValue(false);

    renderLoadedRoute({ data });

    expect(
      await screen.findByRole("heading", {
        name: "This page is not published yet",
      }),
    ).toBeVisible();
    expect(getDraftMock).not.toHaveBeenCalled();
    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
  });

  it("returns not found when live desktop access denies a mirrored page", async () => {
    isDesktopMock.mockReturnValue(true);
    liveDraftExistsMock.mockResolvedValue(true);
    const dataPage = { ...createDataPage(), visibility: "workspace" as const };
    getByIdMock.mockResolvedValue(dataPage);
    rpcMock.mockImplementation(async (name: string) => {
      return name !== "util__auth_user_may_select_data_page";
    });

    renderLoadedRoute({ data: await getLoader()(createLoaderArgs()) });

    expect(await screen.findByText("Not Found")).toBeVisible();
    expect(screen.queryByText(dataPage.name)).not.toBeInTheDocument();
    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
    expect(getDraftMock).not.toHaveBeenCalled();
  });

  it("rechecks the current desktop role when retrying a failed read", async () => {
    isDesktopMock.mockReturnValue(true);
    getDraftMock.mockRejectedValueOnce(new Error("The draft read failed"));
    const { container } = renderLoadedRoute({
      data: await getLoader()(createLoaderArgs()),
    });
    const preview = within(container);
    expect(
      await preview.findByText("This page couldn't be loaded."),
    ).toBeVisible();

    freshCanAccessResourceMock.mockResolvedValue(false);
    fireEvent.click(preview.getByRole("button", { name: "Try again" }));

    expect(
      await screen.findByRole("heading", {
        name: "This page is not published yet",
      }),
    ).toBeVisible();
    expect(getDraftMock).toHaveBeenCalledOnce();
    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
  });

  it("returns not found when live web access denies a cached page", async () => {
    getByIdMock.mockResolvedValue({
      ...createDataPage(),
      visibility: "workspace",
    });
    hasLivePreviewRowMock.mockResolvedValue(false);

    renderLoadedRoute({ data: await getLoader()(createLoaderArgs()) });

    expect(await screen.findByText("Not Found")).toBeVisible();
    expect(screen.queryByText(createDataPage().name)).not.toBeInTheDocument();
    expect(getDraftMock).not.toHaveBeenCalled();
  });

  it("admits a saved desktop draft after both current grants are verified", async () => {
    isDesktopMock.mockReturnValue(true);
    liveDraftExistsMock.mockResolvedValue(true);

    renderLoadedRoute({ data: await getLoader()(createLoaderArgs()) });

    expect(
      await screen.findByRole("heading", { name: DRAFT_TITLE }),
    ).toBeVisible();
    expect(rpcMock).toHaveBeenCalledWith(
      "util__auth_user_may_select_data_page",
      { p_data_page_id: DATA_PAGE_ID },
    );
    expect(rpcMock).toHaveBeenCalledWith(
      "data_pages__auth_user_has_draft_grant",
      { p_data_page_id: DATA_PAGE_ID },
    );
  });

  it("offers a retry without desktop page content when fresh authorization fails", async () => {
    isDesktopMock.mockReturnValue(true);
    liveDraftExistsMock.mockResolvedValue(true);
    rpcMock.mockRejectedValue(new Error("Authorization could not be checked"));

    const { container } = renderLoadedRoute({
      data: await getLoader()(createLoaderArgs()),
    });

    expect(
      await within(container).findByText("This page couldn't be loaded."),
    ).toBeVisible();
    expect(container).not.toHaveTextContent(createDataPage().name);
    expect(getDraftMock).not.toHaveBeenCalled();
  });

  it("keeps published legacy content on desktop when only draft access is denied", async () => {
    isDesktopMock.mockReturnValue(true);
    liveDraftExistsMock.mockResolvedValue(true);
    const dataPage = { ...createDataPage(), visibility: "workspace" as const };
    getByIdMock.mockResolvedValue(dataPage);
    rpcMock.mockImplementation(async (name: string) => {
      return name !== "data_pages__auth_user_has_draft_grant";
    });

    renderLoadedRoute({ data: await getLoader()(createLoaderArgs()) });

    expect(await screen.findByTestId("data-page-viewer")).toHaveTextContent(
      dataPage.name,
    );
    expect(screen.queryByText(DRAFT_TITLE)).not.toBeInTheDocument();
    expect(getDraftMock).not.toHaveBeenCalled();
  });
});

await vi.hoisted(async () => {
  await import("../../../../../views/DataPageView/DraftReaderView/__tests__/previewRoute.testFixtures");
});
