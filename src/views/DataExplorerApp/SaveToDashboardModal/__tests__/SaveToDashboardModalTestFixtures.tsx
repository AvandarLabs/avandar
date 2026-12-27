/** Dashboard records and rendering for the save modal tests. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AvandarAppProvider } from "@/components/providers/AvandarAppProvider";
import { render } from "@/test-utils";
import { SaveToDashboardModal } from "@/views/DataExplorerApp/SaveToDashboardModal/SaveToDashboardModal";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactElement } from "react";

function _makeDashboard(overrides: Partial<Dashboard.T> = {}): Dashboard.T {
  const id = (overrides.id ??
    "00000000-0000-4000-8000-000000000001") as Dashboard.Id;
  return {
    __type: "Dashboard",
    id,
    name: "Existing Dashboard",
    slug: undefined,
    description: undefined,
    isPublic: false,
    visibility: "draft",
    isRestricted: false,
    ownerId: "00000000-0000-4000-8000-0000000000bb" as User.Id,
    ownerProfileId: "00000000-0000-4000-8000-0000000000cc" as UserProfile.Id,
    workspaceId: "00000000-0000-4000-8000-0000000000aa" as Workspace.Id,
    config: createPartialDoubleForTest<Dashboard.T["config"]>({
      root: { props: { title: "Existing" } },
      content: [{ type: "HeadingBlock", props: { id: "h-1", text: "Pre" } }],
    }),
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    ...overrides,
  };
}

type ModalProps = Parameters<typeof SaveToDashboardModal>[0];

function _renderModal(props: Partial<ModalProps> = {}): {
  onClose: ReturnType<typeof vi.fn>;
} {
  const onClose = vi.fn();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    (
      <QueryClientProvider client={queryClient}>
        <AvandarAppProvider>
          <SaveToDashboardModal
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
      </QueryClientProvider>
    ) as ReactElement,
  );
  return { onClose };
}

/** Shared records and rendering for the save modal. */
export const SaveToDashboardModalTestFixtures = {
  /** Creates a dashboard fixture for save modal tests. */
  _makeDashboard,
  /** Renders the save-to-dashboard modal with test providers. */
  renderModal: _renderModal,
};
