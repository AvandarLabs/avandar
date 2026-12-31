/** Redirect coverage for the legacy printed-QR data page URL. */
import { describe, expect, it, vi } from "vitest";

const { getByIdMock } = vi.hoisted(() => {
  return { getByIdMock: vi.fn() };
});

vi.mock("@/clients/dataPages/DataPageClient/DataPageClient", () => {
  return { DataPageClient: { getById: getByIdMock } };
});

vi.mock("@/views/DataPagesApp/DataPageViewerView/DataPageViewerView", () => {
  return {
    DataPageViewerView: () => {
      return null;
    },
  };
});

vi.mock(
  "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager",
  () => {
    return {
      DataExplorerStateManager: {
        Provider: () => {
          return null;
        },
      },
    };
  },
);

const { Route } = await import("./$dataPageId");

type DataPageRouteLoader = (args: {
  params: { dataPageId: string; workspaceSlug: string };
}) => Promise<never>;

function _getLoader(): DataPageRouteLoader {
  if (Route.options.loader === undefined) {
    throw new Error("The legacy dashboard route must define a loader.");
  }

  return Route.options.loader as DataPageRouteLoader;
}

describe("/public/dashboards/$workspaceSlug/$dataPageId", () => {
  it("replaces the legacy URL with the canonical dashboard ID URL", async () => {
    const dataPageId = "11111111-1111-4111-8111-111111111111";
    getByIdMock.mockResolvedValue({ slug: "ignored-legacy-slug" });

    await expect(
      Promise.resolve().then(() => {
        return _getLoader()({
          params: { dataPageId, workspaceSlug: "discarded-workspace" },
        });
      }),
    ).rejects.toMatchObject({
      options: {
        params: { slugOrId: dataPageId },
        replace: true,
        to: "/d/$slugOrId",
      },
    });

    expect(getByIdMock).not.toHaveBeenCalled();
  });
});
