import { Model } from "@avandar/models";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TestProviders } from "@/test-utils";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactElement, ReactNode } from "react";

const { navigateMock, puckRenderMock, publishedDatasetsState } = vi.hoisted(
  () => {
    return {
      navigateMock: vi.fn(),
      puckRenderMock: vi.fn(),
      publishedDatasetsState: {
        isLoadingDatasets: false,
        error: undefined as Error | undefined,
      },
    };
  },
);

const DATA_PAGE_ID = "11111111-1111-4111-8111-111111111111" as DataPage.Id;
const WORKSPACE_ID = "44444444-4444-4444-8444-444444444444" as Workspace.Id;
const SNAPSHOT_REVISION = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

vi.mock("@puckeditor/core/puck.css", () => {
  return {};
});

vi.mock("@puckeditor/core", async () => {
  const { createElement } = await import("react");
  type Props = { metadata: unknown };
  return {
    Render: ({ metadata }: Props): ReactElement => {
      puckRenderMock(metadata);
      return createElement("div", { "data-testid": "data-page-render" });
    },
  };
});

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const { createElement } = await import("react");
  const actual =
    await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ children, to }: { children: ReactNode; to: string }) => {
      return createElement("a", { href: to }, children);
    },
    useNavigate: (): typeof navigateMock => {
      return navigateMock;
    },
  };
});

vi.mock(
  "@/views/DataPagesApp/DataPageEditorView/useDataPagePuckConfig/useDataPagePuckConfig",
  () => {
    return {
      useDataPagePuckConfig: (): Record<string, unknown> => {
        return {};
      },
    };
  },
);

vi.mock(
  "@/views/DataPagesApp/DataPageViewerView/useEnsurePublishedDataPageDatasets/useEnsurePublishedDataPageDatasets",
  () => {
    return {
      // The real hook returns an object that the view destructures by name. A
      // tuple would type-check here (`vi.mock` factories are not checked
      // against the real module) but hand the view `undefined` for every
      // field, silently disabling its loading and error branches.
      useEnsurePublishedDataPageDatasets: (): {
        isLoadingDatasets: boolean;
        error: Error | undefined;
      } => {
        return { ...publishedDatasetsState };
      },
    };
  },
);

vi.mock("@/views/DataPagesApp/AvaPage/utils/upgradeAvaPageData", () => {
  return {
    upgradeAvaPageData: <T,>(data: T): T => {
      return data;
    },
  };
});

vi.mock(
  "@/views/DataPagesApp/AvaPage/migrations/getVersionFromAvaPageData",
  () => {
    return {
      getVersionFromAvaPageData: (): number => {
        return 1;
      },
    };
  },
);

const { DataPageViewerView } = await import("./DataPageViewerView");

function _createDataPage(
  options: Readonly<{
    visibility: DataPage.Visibility;
    snapshotRevision?: string | undefined;
  }>,
): DataPage.T {
  const { visibility, snapshotRevision = SNAPSHOT_REVISION } = options;
  const now = new Date().toISOString();
  return Model.make("DataPage", {
    id: DATA_PAGE_ID,
    config: { root: { props: {} }, content: [] },
    createdAt: now,
    description: undefined,
    isPublic: visibility === "public",
    isRestricted: false,
    pageType: "dashboard",
    name: "Dashboard",
    ownerId: "22222222-2222-4222-8222-222222222222" as User.Id,
    ownerProfileId: "33333333-3333-4333-8333-333333333333" as UserProfile.Id,
    slug: "data_page",
    snapshotRevision,
    updatedAt: now,
    workspaceId: WORKSPACE_ID,
    visibility,
  });
}

function _renderViewer(
  props: Partial<Parameters<typeof DataPageViewerView>[0]> = {},
): void {
  render(
    <TestProviders>
      <DataPageViewerView
        dataPage={_createDataPage({ visibility: "draft" })}
        workspaceSlug="acme"
        {...props}
      />
    </TestProviders>,
  );
}

describe("DataPageViewerView", () => {
  beforeEach(() => {
    navigateMock.mockClear();
    puckRenderMock.mockClear();
    publishedDatasetsState.isLoadingDatasets = false;
    publishedDatasetsState.error = undefined;
  });

  it("holds back the dashboard until its published datasets have loaded", () => {
    publishedDatasetsState.isLoadingDatasets = true;
    _renderViewer({
      dataPage: _createDataPage({ visibility: "public" }),
      mode: "published",
    });

    expect(screen.getByText("Loading dashboard datasets")).toBeInTheDocument();
    // Rendering the blocks before their data exists would show a data page of
    // empty visualizations that looks like a published data page with no data.
    expect(screen.queryByTestId("data-page-render")).not.toBeInTheDocument();
  });

  it("denies a draft that reaches a published viewer", () => {
    _renderViewer({
      dataPage: _createDataPage({ visibility: "draft" }),
      mode: "published",
    });

    expect(
      screen.getByRole("heading", { name: "You need access" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("data-page-render")).not.toBeInTheDocument();
  });

  it("denies a published dashboard without a committed snapshot revision", () => {
    _renderViewer({
      dataPage: {
        ..._createDataPage({ visibility: "public" }),
        snapshotRevision: undefined,
      },
      mode: "published",
    });

    expect(
      screen.getByRole("heading", { name: "You need access" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("data-page-render")).not.toBeInTheDocument();
  });

  it.each([
    [
      "public",
      {
        auth: "public",
        workspaceId: undefined,
        dataPageId: DATA_PAGE_ID,
        snapshotRevision: SNAPSHOT_REVISION,
      },
    ],
    [
      "workspace",
      {
        auth: "workspace_published",
        workspaceId: WORKSPACE_ID,
        dataPageId: DATA_PAGE_ID,
        snapshotRevision: SNAPSHOT_REVISION,
      },
    ],
  ] as const)(
    "renders a %s dashboard with its published metadata",
    (visibility, metadata) => {
      _renderViewer({
        dataPage: _createDataPage({ visibility }),
        mode: "published",
      });

      expect(screen.getByTestId("data-page-render")).toBeInTheDocument();
      expect(puckRenderMock).toHaveBeenLastCalledWith(metadata);
    },
  );

  it.each([
    [
      "draft",
      "Not yet published. Viewers will not see this.",
      {
        auth: "workspace",
        workspaceId: WORKSPACE_ID,
        dataPageId: DATA_PAGE_ID,
      },
    ],
    [
      "public",
      "This dashboard is published publicly.",
      {
        auth: "public",
        workspaceId: undefined,
        dataPageId: DATA_PAGE_ID,
        snapshotRevision: SNAPSHOT_REVISION,
      },
    ],
    [
      "workspace",
      "Published to your workspace.",
      {
        auth: "workspace_published",
        workspaceId: WORKSPACE_ID,
        dataPageId: DATA_PAGE_ID,
        snapshotRevision: SNAPSHOT_REVISION,
      },
    ],
  ] as const)(
    "shows the %s publication status and metadata in preview mode",
    (visibility, status, metadata) => {
      _renderViewer({
        dataPage: _createDataPage({ visibility }),
        mode: "preview",
      });

      expect(screen.getByText(status)).toBeInTheDocument();
      expect(puckRenderMock).toHaveBeenLastCalledWith(metadata);
    },
  );

  it("hides the editor button when the previewer cannot edit", () => {
    _renderViewer({ canEdit: false, mode: "preview" });

    expect(
      screen.queryByRole("button", { name: "Back to editor" }),
    ).not.toBeInTheDocument();
  });

  it("returns an editor who can edit to the dashboard editor", () => {
    _renderViewer({ canEdit: true, mode: "preview" });

    fireEvent.click(screen.getByRole("button", { name: "Back to editor" }));

    expect(navigateMock).toHaveBeenCalledWith({
      to: "/$workspaceSlug/dashboards/edit/$dataPageId",
      params: {
        workspaceSlug: "acme",
        dataPageId: DATA_PAGE_ID,
      },
    });
  });
});

it.each([
  ["preview", "draft"],
  ["published", "public"],
  ["published", "workspace"],
] as const)(
  "shows the reload notice on a raised surface in %s mode with %s visibility",
  (mode, visibility) => {
    puckRenderMock.mockClear();
    _renderViewer({
      dataPage: { ..._createDataPage({ visibility }), config: {} },
      mode,
    });
    const heading = screen.getByRole("heading", {
      name: "Reload to open this page",
    });
    const sentence = screen.getByText(
      "This page was made with a newer version of Avandar.",
    );
    const surface = heading.closest(".mantine-Paper-root");
    expect(surface).toContainElement(sentence);
    expect(surface).toHaveAttribute(
      "style",
      expect.stringContaining("var(--ava-surface-raised)"),
    );
    expect(sentence).toHaveAttribute(
      "style",
      expect.stringContaining("var(--mantine-color-neutral-palette-7)"),
    );
    expect(puckRenderMock).not.toHaveBeenCalled();
  },
);
