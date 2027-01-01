import { Model } from "@avandar/models";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AvandarAppProvider } from "@/components/providers/AvandarAppProvider";
import { render } from "@/test-utils";
import { SaveToDataPageModal } from "@/views/DataExplorerApp/SaveToDataPageModal/SaveToDataPageModal";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";

function _makeDataPage(overrides: Partial<DataPage.T> = {}): DataPage.T {
  const id = (overrides.id ??
    "00000000-0000-4000-8000-000000000001") as DataPage.Id;
  return Model.make("DataPage", {
    id,
    name: "Existing Dashboard",
    slug: undefined,
    description: undefined,
    isPublic: false,
    visibility: "draft",
    isRestricted: false,
    pageType: "dashboard",
    ownerId: "00000000-0000-4000-8000-0000000000bb" as User.Id,
    ownerProfileId: "00000000-0000-4000-8000-0000000000cc" as UserProfile.Id,
    workspaceId: "00000000-0000-4000-8000-0000000000aa" as Workspace.Id,
    config: createPartialDoubleForTest<DataPage.T["config"]>({
      root: { props: { title: "Existing" } },
      content: [{ type: "HeadingBlock", props: { id: "h-1", text: "Pre" } }],
    }),
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    ...overrides,
  });
}

function _renderModal(
  props: Partial<Parameters<typeof SaveToDataPageModal>[0]> = {},
): {
  onClose: ReturnType<typeof vi.fn>;
} {
  const onClose = vi.fn();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <AvandarAppProvider>
        <SaveToDataPageModal
          columnBindings={{
            version: 1,
            scopeKey: "explorer",
            sqlKey: "SELECT 1",
            columns: [],
          }}
          rawSql="SELECT 1"
          prompt="Show one"
          vizType="table"
          vizConfig={{ vizType: "table" }}
          workspaceSlug="test-ws"
          onClose={onClose}
          {...props}
        />
      </AvandarAppProvider>
    </QueryClientProvider>,
  );
  return { onClose };
}

/** Shared data page records and rendering for the save modal tests. */
export const SaveToDataPageModalTestFixtures = {
  /** Creates a data page fixture for save modal tests. */
  makeDataPage: _makeDataPage,
  /** Renders the save-to-data-page modal with test providers. */
  renderModal: _renderModal,
};
