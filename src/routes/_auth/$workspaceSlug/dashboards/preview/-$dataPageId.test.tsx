import { describe, expect, it, vi } from "vitest";
import { screen } from "@/test-utils";
import {
  canAccessResourceMock,
  freshCanAccessResourceMock,
  getByIdMock,
  userClientWithCacheMock,
  DATA_PAGE_ID,
  createDataPage,
  getLoader,
  createLoaderArgs,
  renderPreviewComponent,
} from "../../../../../views/DataPageView/DraftReaderView/__tests__/previewRoute.testFixtures";

describe("/$workspaceSlug/dashboards/preview/$dataPageId", () => {
  it("provides viewer edit access to the preview component", async () => {
    const dataPage = createDataPage();
    getByIdMock.mockResolvedValue(dataPage);
    canAccessResourceMock.mockResolvedValue(false);
    freshCanAccessResourceMock.mockResolvedValue(false);

    await expect(getLoader()(createLoaderArgs())).resolves.toEqual({
      kind: "legacy",
      canEdit: false,
      dataPage,
    });
    expect(freshCanAccessResourceMock).toHaveBeenCalledWith({
      resourceId: DATA_PAGE_ID,
      resourceType: "data_page",
      minRole: "editor",
    });
  });

  it("checks current preview edit access without reusing a cached permission", async () => {
    const dataPage = createDataPage();
    getByIdMock.mockResolvedValue(dataPage);
    canAccessResourceMock.mockResolvedValue(true);
    freshCanAccessResourceMock.mockResolvedValue(false);

    await expect(getLoader()(createLoaderArgs())).resolves.toEqual({
      kind: "legacy",
      canEdit: false,
      dataPage,
    });
    expect(freshCanAccessResourceMock).toHaveBeenCalledWith({
      resourceId: DATA_PAGE_ID,
      resourceType: "data_page",
      minRole: "editor",
    });
    expect(userClientWithCacheMock).not.toHaveBeenCalled();
  });

  it("denies a viewer on a draft dashboard", async () => {
    // `draft` means the owner has not decided it is ready for anyone else.
    // That is the whole product meaning of the state.
    const dataPage = { ...createDataPage(), visibility: "draft" as const };
    getByIdMock.mockResolvedValue(dataPage);
    freshCanAccessResourceMock.mockResolvedValue(false);

    const data = await getLoader()(createLoaderArgs());

    expect(data).toMatchObject({
      canEdit: false,
      dataPage: { visibility: "draft" },
    });
  });

  it("admits a viewer once the dashboard is published to the workspace", async () => {
    const dataPage = {
      ...createDataPage(),
      visibility: "workspace" as const,
    };
    getByIdMock.mockResolvedValue(dataPage);
    freshCanAccessResourceMock.mockResolvedValue(false);

    const data = await getLoader()(createLoaderArgs());

    expect(data).toMatchObject({
      canEdit: false,
      dataPage: { visibility: "workspace" },
    });
  });

  it("admits an editor on a draft, which is the whole point of preview", async () => {
    const dataPage = { ...createDataPage(), visibility: "draft" as const };
    getByIdMock.mockResolvedValue(dataPage);
    freshCanAccessResourceMock.mockResolvedValue(true);

    const data = await getLoader()(createLoaderArgs());

    expect(data).toMatchObject({ canEdit: true });
  });

  it("renders the access-denied view instead of the dashboard when denied", () => {
    renderPreviewComponent({ isAccessDenied: true });

    expect(screen.getByText("You need access")).toBeInTheDocument();
    expect(screen.queryByTestId("data-page-viewer")).toBeNull();
  });

  it("renders the dashboard when access is allowed", () => {
    renderPreviewComponent({ isAccessDenied: false });

    expect(screen.getByTestId("data-page-viewer")).toBeInTheDocument();
    expect(screen.queryByText("You need access")).toBeNull();
  });

  it("passes a linked tile id to the dashboard viewer", () => {
    renderPreviewComponent({ isAccessDenied: false, tile: "DataViz-1" });

    expect(screen.getByTestId("data-page-viewer")).toHaveAttribute(
      "data-highlighted-tile-id",
      "DataViz-1",
    );
  });
});

await vi.hoisted(async () => {
  await import("../../../../../views/DataPageView/DraftReaderView/__tests__/previewRoute.testFixtures");
});
