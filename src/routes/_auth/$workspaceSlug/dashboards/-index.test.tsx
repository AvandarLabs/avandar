/** Route-adapter coverage for how the data pages index queries. */
import { describe, expect, it, vi } from "vitest";
import { render } from "@/test-utils";
import type { ReactNode } from "react";

const { useGetAllMock, listViewMock } = vi.hoisted(() => {
  return { useGetAllMock: vi.fn(), listViewMock: vi.fn() };
});

vi.mock("@/clients/dataPages/DataPageClient/DataPageClient", () => {
  return { DataPageClient: { useGetAll: useGetAllMock } };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-1", slug: "acme", name: "Acme" };
    },
  };
});

vi.mock("@/views/DataPagesApp/DataPageListView/DataPageListView", () => {
  return {
    DataPageListView: (props: unknown): ReactNode => {
      listViewMock(props);
      return null;
    },
  };
});

vi.mock("@tanstack/react-router", async (original) => {
  return {
    ...(await original<typeof import("@tanstack/react-router")>()),
    useNavigate: () => {
      return vi.fn();
    },
  };
});

const { Route } = await import("./index");

function _renderRouteComponent(): void {
  useGetAllMock.mockReturnValue([[], false]);
  vi.spyOn(Route, "useSearch").mockReturnValue({});
  vi.spyOn(Route, "useParams").mockReturnValue({ workspaceSlug: "acme" });
  const Component = Route.options.component as () => ReactNode;
  render(<Component />);
}

describe("/$workspaceSlug/dashboards/", () => {
  it("scopes the query to the workspace and nothing else", () => {
    // Both halves matter. Dropping `owner_id` is what lets a data page shared
    // with you appear at all, and keeping `workspace_id` is what stops this
    // page listing every public data page in the instance:
    // `util__auth_user_may_select_data_page` returns true on `is_public`
    // before it ever looks at workspace membership, so RLS will not scope
    // this list on its own.
    _renderRouteComponent();

    expect(useGetAllMock).toHaveBeenCalledWith({
      where: { workspace_id: { eq: "workspace-1" } },
    });
    const [queryOptions] = useGetAllMock.mock.calls[0] as [
      { where: Record<string, unknown> },
    ];
    expect(queryOptions.where).not.toHaveProperty("owner_id");
  });
});
