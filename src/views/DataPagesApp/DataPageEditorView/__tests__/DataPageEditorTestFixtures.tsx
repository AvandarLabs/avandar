type Props = { children: ReactNode };
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type RenderOptions, render } from "@/test-utils";
import { DataPageEditorStateManager } from "@/views/DataPagesApp/DataPageEditorStateManager/DataPageEditorStateManager";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactElement, ReactNode } from "react";

function renderWithProviders(
  ui: ReactElement,
  options?: Omit<RenderOptions, "wrapper">,
): ReturnType<typeof render> {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(ui, {
    wrapper: ({ children }: Readonly<Props>) => {
      return (
        <QueryClientProvider client={queryClient}>
          <DataPageEditorStateManager.Provider>
            {children}
          </DataPageEditorStateManager.Provider>
        </QueryClientProvider>
      );
    },
    ...options,
  });
}

function _makeDataPage(): DataPage.T {
  return {
    __type: "DataPage",
    id: "00000000-0000-4000-8000-000000000001" as DataPage.Id,
    name: "Test Dashboard",
    slug: "test-data-page",
    description: undefined,
    isPublic: false,
    visibility: "draft",
    isRestricted: false,
    pageType: "dashboard",
    ownerId: "00000000-0000-4000-8000-000000000002" as User.Id,
    ownerProfileId: "00000000-0000-4000-8000-000000000003" as UserProfile.Id,
    workspaceId: "00000000-0000-4000-8000-000000000004" as Workspace.Id,
    config: {
      root: {
        props: {
          title: "Test Dashboard",
          schemaVersion: 1,
          author: "",
          containerMaxWidth: { unit: "%", value: 100 },
          horizontalPadding: "md",
          isAuthorHidden: false,
          isPublishedAtHidden: false,
          isSubtitleHidden: false,
          isTitleHidden: false,
          publishedAt: "",
          subtitle: "",
          verticalPadding: "lg",
        },
      },
      content: [],
    } as DataPage.T["config"],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Renders inside a query client and `DataPageEditorStateManager.Provider`,
 * and builds a minimal draft `DataPage.T` to edit. Used only by the
 * `DataPageEditorView` tests.
 */
export const DataPageEditorTestFixtures = {
  /** Renders with providers. */
  renderWithProviders,
  /** Makes data page. */
  _makeDataPage,
};
