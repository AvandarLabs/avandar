import { DirectionProvider } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, vi } from "vitest";
import { Permissions } from "$/models/Permissions/Permissions";
import * as serverApi from "$/ServerApiClient/createServerApiClient";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import * as pageTypeClient from "@/clients/dataPages/changeDataPageType/changeDataPageType";
import * as storedCopy from "@/clients/dataPages/drafts/copyStoredDataPage/copyStoredDataPage";
import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { UserClient } from "@/clients/UserClient";
import { fireEvent, render, screen } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import { DataPageTable } from "../../DataPageTable/DataPageTable";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataPageListSearch } from "../../DataPageListSearch/DataPageListSearch";
import type { DataPageRow } from "../../makeDataPageRows/makeDataPageRows";
import type { Session } from "@supabase/supabase-js";
import type { ComponentProps, ReactElement, ReactNode } from "react";

/** Account that owns the primary test page. */
export const ACCOUNT = "author" as User.Id;

/** Alternate signed-in account. */
export const OTHER_ACCOUNT = "another-account" as User.Id;

/** Workspace hosting the test pages. */
export const WORKSPACE = "workspace" as Workspace.Id;

/** Result of a saved type change. */
export const CHANGED: Extract<
  Awaited<ReturnType<typeof pageTypeClient.changeDataPageType>>,
  { status: "changed" }
> = {
  status: "changed",
  updatedAt: "2026-03-02T12:00:00.000001Z",
} as const;

/** Persisted page represented by the primary row. */
export const PAGE = createPartialDoubleForTest<DataPage.T>({
  id: "source" as DataPage.Id,
  workspaceId: WORKSPACE,
  name: "Meals",
  pageType: "dashboard",
  visibility: "public",
  updatedAt: "2026-03-01T12:00:00Z",
});

/** List row owned by the signed-in account. */
export const OWN_ROW: DataPageRow = {
  dataPage: PAGE,
  title: "Meals",
  isMine: true,
  isKnownToBeEditable: true,
  lastEditedAt: "2026-03-01T12:00:00Z",
};

/** List row shared with the signed-in account. */
export const SHARED_ROW: DataPageRow = {
  ...OWN_ROW,
  isMine: false,
  isKnownToBeEditable: false,
};

/** Second page in filter and sort tests. */
export const SECOND_ROW: DataPageRow = {
  ...OWN_ROW,
  dataPage: { ...PAGE, id: "other-page" as DataPage.Id, pageType: "blank" },
  title: "Another page",
};

/** Result of copying the test page. */
export const COPY: Extract<
  Awaited<ReturnType<typeof storedCopy.copyStoredDataPage>>,
  { status: "copied" }
> = {
  status: "copied",
  dataPageId: "copied-page" as DataPage.Id,
  name: "Meals (copy)",
  missingPictureCount: 0,
} as const;

/** Mocked navigation, account and connectivity state. */
const mocks = vi.hoisted(() => {
  return {
    accountId: "author",
    hasDraftGrant: vi.fn(),
    getMemberRoles: vi.fn<() => Promise<UserAppRolesMatrix>>(),
    navigate: vi.fn(),
    online: true,
    platform: "web",
    canCreateDataPage: true,
    workspaceOwnerId: "another-account",
  };
});

export { mocks };

vi.mock("@tanstack/react-router", async (original) => {
  return {
    ...(await original<typeof import("@tanstack/react-router")>()),
    Link: ({
      children,
      params,
      to,
      ...props
    }: ComponentProps<"a"> & {
      params: { workspaceSlug: string; dataPageId: string };
      to: string;
    }) => {
      return (
        <a
          href={to
            .replace("$workspaceSlug", params.workspaceSlug)
            .replace("$dataPageId", params.dataPageId)}
          {...props}
        >
          {children}
        </a>
      );
    },
    useNavigate: () => {
      return mocks.navigate;
    },
    useParams: () => {
      return { workspaceSlug: "acme" };
    },
  };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return { id: mocks.accountId };
    },
  };
});

vi.mock(
  "@/clients/permissions/PermissionsClientOperations",
  async (original) => {
    const operations =
      await original<
        typeof import("@/clients/permissions/PermissionsClientOperations")
      >();
    return { ...operations, getMemberAppRoles: mocks.getMemberRoles };
  },
);

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: WORKSPACE, ownerId: mocks.workspaceOwnerId };
    },
  };
});

vi.mock("@/hooks/usePlatformInfo/usePlatformInfo", () => {
  return {
    usePlatformInfo: () => {
      return mocks.platform;
    },
  };
});

vi.mock("@/lib/hooks/browser/useIsOnline/useIsOnline", () => {
  return {
    useIsOnline: () => {
      return mocks.online;
    },
  };
});

/** A role matrix with the data-page role under test. */
export function makeDataPageRoles(canCreate: boolean): UserAppRolesMatrix {
  return {
    ...Permissions.RolesMatrix.Builtins.EmptyMatrix,
    data_pages: canCreate ? "editor" : "viewer",
  };
}

beforeEach(() => {
  mocks.accountId = ACCOUNT;
  mocks.online = true;
  mocks.platform = "web";
  mocks.canCreateDataPage = true;
  mocks.workspaceOwnerId = OTHER_ACCOUNT;
  mocks.navigate.mockReset().mockResolvedValue(undefined);
  mocks.hasDraftGrant.mockReset().mockResolvedValue(true);
  mocks.getMemberRoles.mockReset().mockImplementation(async () => {
    return makeDataPageRoles(mocks.canCreateDataPage);
  });
  vi.spyOn(UserClient, "canAccessResource").mockResolvedValue(true);
  vi.spyOn(serverApi, "createServerApiClient").mockReturnValue(
    createPartialDoubleForTest<
      ReturnType<typeof serverApi.createServerApiClient>
    >({
      rpc: mocks.hasDraftGrant,
    }),
  );
  vi.spyOn(AuthClient, "getCurrentSession").mockImplementation(async () => {
    return createPartialDoubleForTest<Session>({
      user: { id: mocks.accountId },
    });
  });
  vi.spyOn(storedCopy, "copyStoredDataPage").mockResolvedValue(COPY);
  vi.spyOn(pageTypeClient, "changeDataPageType").mockResolvedValue(CHANGED);
  vi.spyOn(notifications, "show").mockReturnValue("notification");
  vi.spyOn(Logger, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

function _makeTable({
  pages,
  search,
}: Readonly<{
  pages: DataPageRow[];
  search: DataPageListSearch;
}>): ReactElement {
  return (
    <DataPageTable
      rows={pages}
      workspaceSlug="acme"
      search={search}
      onSearch={vi.fn()}
      getOfflineStatus={() => {
        return "none";
      }}
    />
  );
}

function _makeListQueryClient(hasCachedRoles: boolean): QueryClient {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 6 * 60_000 } },
  });
  if (hasCachedRoles) {
    client.setQueryData(
      PermissionsClient.QueryKeys.getMemberAppRoles({
        workspaceId: WORKSPACE,
        userId: mocks.accountId as User.Id,
      }),
      makeDataPageRoles(mocks.canCreateDataPage),
    );
  }
  return client;
}

/** Renders the table and exposes its primary row menu. */
export function renderList({
  rows = [OWN_ROW],
  search = {},
  direction = "ltr",
  hasCachedRoles = true,
}: Readonly<{
  rows?: DataPageRow[];
  search?: DataPageListSearch;
  direction?: "ltr" | "rtl";
  hasCachedRoles?: boolean;
}>): {
  client: QueryClient;
  trigger: HTMLElement;
  refreshRows: (pages: DataPageRow[]) => void;
} {
  const client = _makeListQueryClient(hasCachedRoles);
  const makeTable = (pages: DataPageRow[]): ReactElement => {
    return _makeTable({ pages, search });
  };
  const rendered = render(makeTable(rows), {
    wrapper: ({ children }: { children: ReactNode }) => {
      return (
        <QueryClientProvider client={client}>
          <DirectionProvider
            initialDirection={direction}
            detectDirection={false}
          >
            {children}
          </DirectionProvider>
        </QueryClientProvider>
      );
    },
  });
  const trigger = screen.getByRole("button", { name: "More for Meals" });
  return {
    client,
    trigger,
    refreshRows: (pages: DataPageRow[]): void => {
      return rendered.rerender(makeTable(pages));
    },
  };
}

/** Opens the row menu and returns its first item. */
export async function openMenu(trigger: HTMLElement): Promise<HTMLElement> {
  fireEvent.click(trigger);
  return screen.findByRole("menuitem", { name: "Open" });
}

/** Opens the type submenu and returns its article item. */
export async function openTypeChoices(): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole("menuitem", { name: "Change type" }));
  return screen.findByRole("menuitemradio", { name: "Article or blog post" });
}
