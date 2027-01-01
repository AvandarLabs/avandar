import { useMutation } from "@avandar/query-hooks";
import { vi } from "vitest";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { ReactNode } from "react";

/**
 * The ownership badge is driven by a comparison against the current user's
 * profile, which arrives one tick after the data pages do. These tests exist
 * because that gap is user-visible: the wrong default badges every card on the
 * grid and then un-badges them.
 */
const mocks = vi.hoisted(() => {
  return {
    userProfile: undefined as
      | { userId: string; profileId?: string }
      | undefined,
    isLoadingUserProfile: true,
    insert: vi.fn(),
    navigate: vi.fn(),
    notifyError: vi.fn(),
    logError: vi.fn(),
    rowTitle: undefined as string | undefined,
    rowsCalls: vi.fn(),
  };
});

export { mocks };

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: mocks.notifyError };
});
vi.mock("@/utils/Logger", () => {
  return { Logger: { error: mocks.logError } };
});
vi.mock("../useDataPageRows/useDataPageRows", () => {
  return {
    useDataPageRows: ({ dataPages }: Readonly<{ dataPages: DataPage.T[] }>) => {
      mocks.rowsCalls();
      return {
        rows: dataPages.map((dataPage) => {
          return {
            dataPage,
            title: mocks.rowTitle ?? dataPage.name,
            lastEditedAt: dataPage.updatedAt,
            isMine: true,
          };
        }),
        getOfflineStatus: () => {
          return "none";
        },
      };
    },
  };
});
vi.mock("../DataPageRowMenu/useCanEditDataPage", () => {
  return {
    useCanEditDataPage: () => {
      return {
        canEdit: true,
        canCopy: true,
        canOfferCopy: true,
        isCopyUnconfirmed: false,
        isChecking: false,
        isUnavailable: false,
      };
    },
  };
});
vi.mock("@tanstack/react-router", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...original,
    useNavigate: () => {
      return mocks.navigate;
    },
    useParams: () => {
      return { workspaceSlug: "acme" };
    },
    Link: ({ children }: { children: ReactNode }) => {
      return <a href="/page">{children}</a>;
    },
  };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return undefined;
    },
  };
});

vi.mock("@/hooks/users/useCurrentUserProfile", () => {
  return {
    useCurrentUserProfile: (): readonly [unknown, boolean] => {
      return [mocks.userProfile, mocks.isLoadingUserProfile] as const;
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-1", slug: "acme", name: "Acme" };
    },
  };
});

vi.mock("@/clients/datasets/DatasetClient/DatasetClient", () => {
  return {
    DatasetClient: {
      useGetAll: () => {
        return [[], false] as const;
      },
    },
  };
});

vi.mock("@/clients/datasets/LocalDatasetClient/LocalDatasetClient", () => {
  return {
    LocalDatasetClient: {
      useGetAll: () => {
        return [[], false] as const;
      },
    },
  };
});

vi.mock("@/clients/dataPages/DataPageClient/DataPageClient", () => {
  return {
    DataPageClient: {
      QueryKeys: {
        getAll: () => {
          return ["data_pages"];
        },
      },
      insert: mocks.insert,
      useInsert: (options: Parameters<typeof useMutation>[0]) => {
        return useMutation({ ...options, mutationFn: mocks.insert });
      },
    },
  };
});

vi.mock("@/components/layouts/AppSlate/AppSlate", () => {
  return {
    AppSlate: ({
      children,
      toolbarButtonSection,
    }: {
      children: ReactNode;
      toolbarButtonSection: ReactNode;
    }): ReactNode => {
      return (
        <>
          {toolbarButtonSection}
          {children}
        </>
      );
    },
  };
});
