import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { createElement, useState } from "react";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { Permissions } from "$/models/Permissions/Permissions";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { useUserAppRoles } from "@/hooks/permissions/useUserAppRoles/useUserAppRoles";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@/test-utils";
import { WorkspaceUserPermissionsDrawer } from "@/views/WorkspaceSettingsPage/WorkspaceUserPermissionsDrawer/WorkspaceUserPermissionsDrawer";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

type SaveParams = {
  targetMatrix: UserAppRolesMatrix;
  userGroupIds: readonly string[];
};

const mocks = vi.hoisted(() => {
  return {
    readMembers: vi.fn<() => Promise<UserProfile.WorkspaceMember[]>>(),
    readRole: vi.fn<() => Promise<UserAppRolesMatrix>>(),
    readGroupIds: vi.fn<() => Promise<readonly string[]>>(),
    readGroups: vi.fn<() => Promise<unknown[]>>(),
    save: vi.fn<(params: Readonly<SaveParams>) => Promise<void>>(),
    getCurrentUser: vi.fn<() => { id: string }>(),
    notifyError: vi.fn<(options: { title: string; message: string }) => void>(),
  };
});

/**
 * The reads, the save, the signed-in person and the error message, for a test
 * to set or inspect.
 */
export const drawerMocks = mocks;

vi.mock(
  "@/clients/permissions/PermissionsClientOperations",
  async (importOriginal) => {
    return {
      ...(await importOriginal<
        typeof import("@/clients/permissions/PermissionsClientOperations")
      >()),
      getMemberAppRoles: mocks.readRole,
      saveMemberWorkspaceRoles: (
        _deps: unknown,
        params: Readonly<SaveParams>,
      ) => {
        return mocks.save(params);
      },
    };
  },
);

vi.mock(
  "@/clients/permissions/PermissionMembershipHelpers",
  async (importOriginal) => {
    return {
      ...(await importOriginal<
        typeof import("@/clients/permissions/PermissionMembershipHelpers")
      >()),
      getMemberUserGroupIds: mocks.readGroupIds,
      getUserGroupsFromWorkspace: mocks.readGroups,
    };
  },
);

vi.mock("@/clients/WorkspaceClient", async () => {
  const { createServiceClient } = await import("@avandar/clients");
  const { withQueryHooks } = await import("@avandar/query-hooks");
  return {
    WorkspaceClient: withQueryHooks(
      {
        ...createServiceClient("WorkspaceClient"),
        getUsersForWorkspace: mocks.readMembers,
      },
      { queryFns: ["getUsersForWorkspace"] },
    ),
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace" };
    },
  };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: mocks.getCurrentUser,
  };
});

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: mocks.notifyError, notifySuccess: vi.fn() };
});

const AMARA: UserProfile.WorkspaceMember = {
  profileId: "profile" as UserProfile.Id,
  membershipId: "membership" as UserProfile.MembershipId,
  userId: "member" as User.Id,
  workspaceId: "workspace" as Workspace.Id,
  email: "amara@example.test",
  fullName: "Amara Kamau",
  displayName: "Amara",
  createdAt: new Date(0),
  updatedAt: new Date(0),
  roleGroupId: null,
  roleGroupName: null,
  roleGroupIsBuiltin: null,
  tags: [],
};

/** The access that the database holds for Amara. */
export const storedAccess: {
  roleMatrix: UserAppRolesMatrix;
  userGroupIds: readonly string[];
} = {
  /** The rights that Amara holds through a role group. */
  roleMatrix: Permissions.RolesMatrix.Builtins.GlobalViewer,
  /** The user groups that Amara is in. */
  userGroupIds: ["north"],
};

/** The user groups of the workspace. */
export const WORKSPACE_GROUPS = [
  { id: "north", workspaceId: "workspace", name: "North", color: "" },
  { id: "west", workspaceId: "workspace", name: "West", color: "" },
];

/** The list of members next to the drawer. */
function MemberList(): JSX.Element {
  const [members = []] = WorkspaceClient.useGetUsersForWorkspace({
    workspaceId: AMARA.workspaceId,
  });
  const [member, setMember] = useState<UserProfile.WorkspaceMember | null>(
    null,
  );
  return (
    <>
      {members.map((listed) => {
        return (
          <button
            key={listed.userId}
            onClick={() => {
              setMember(listed);
            }}
          >
            Edit {listed.displayName}
          </button>
        );
      })}
      <WorkspaceUserPermissionsDrawer
        isOpen={member !== null}
        onClose={() => {
          setMember(null);
        }}
        member={member}
      />
    </>
  );
}

/**
 * Makes a cache with the rules of the app, without its wait before a retry.
 * Pass the same one to several renders to let them share what they read.
 */
export function makeQueryClient(): QueryClient {
  const { queries } = AvaQueryClient.getDefaultOptions();
  return new QueryClient({
    defaultOptions: { queries: { ...queries, retryDelay: 1 } },
  });
}

/** Shows the list of members, with the drawer closed. */
export function renderMemberList(queryClient = makeQueryClient()): void {
  render(
    <QueryClientProvider client={queryClient}>
      <MemberList />
    </QueryClientProvider>,
  );
}

/** Starts editing the access of Amara. */
export async function openDrawer(): Promise<void> {
  fireEvent.click(await screen.findByText("Edit Amara"));
}

/** Changes what the browser says about the connection. */
export function setBrowserOnline(isOnline: boolean): void {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(isOnline);
  act(() => {
    window.dispatchEvent(new Event(isOnline ? "online" : "offline"));
  });
}

/** Reads Amara's groups as the database holds them now. */
export async function readStoredGroupIds(): Promise<readonly string[]> {
  return storedAccess.userGroupIds;
}

/** Waits for the button that the form, once shown, saves with. */
export function getSaveButton(): Promise<HTMLElement> {
  return screen.findByRole("button", { name: "Save changes" });
}

/** Waits for the error that the drawer shows in place of the form. */
export async function findDrawerAlert(): Promise<HTMLElement> {
  return within(await screen.findByRole("dialog")).findByRole("alert");
}

async function _waitUntilClosed(): Promise<void> {
  await waitFor(() => {
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
  });
}

/** Saves the form and waits until the drawer has closed. */
export async function saveAndClose(): Promise<void> {
  fireEvent.click(await getSaveButton());
  await _waitUntilClosed();
}

/** Opens the drawer once, so that the next time starts with a cached copy. */
export async function openAndCloseDrawer(): Promise<void> {
  renderMemberList();
  await openDrawer();
  fireEvent.keyDown(await getSaveButton(), { key: "Escape" });
  await _waitUntilClosed();
}

/** Chooses the editor preset in the form. */
export async function pickGlobalEditor(): Promise<void> {
  fireEvent.click(await screen.findByRole("radio", { name: "Global Editor" }));
}

/** Chooses one more group in the form. */
export async function addGroupWest(): Promise<void> {
  const groupPicker = await screen.findByRole("combobox", {
    name: "User groups",
  });
  await waitFor(() => {
    expect(groupPicker).toBeEnabled();
  });
  fireEvent.click(groupPicker);
  fireEvent.click(
    await screen.findByRole("option", { name: "West", hidden: true }),
  );
}

/** Reads the roles that the rest of the app uses for the signed-in person. */
export function renderOwnRoles(queryClient: QueryClient): {
  current: ReturnType<typeof useUserAppRoles>;
} {
  const { result } = renderHook(useUserAppRoles, {
    wrapper: ({ children }: { children: ReactNode }) => {
      return createElement(
        QueryClientProvider,
        { client: queryClient },
        children,
      );
    },
  });
  return result;
}

/**
 * Shows the list of members to Amara. Returns the roles that the rest of the
 * app uses for her.
 */
export function renderMemberListToAmara(
  queryClient = makeQueryClient(),
): ReturnType<typeof renderOwnRoles> {
  const ownRoles = renderOwnRoles(queryClient);
  renderMemberList(queryClient);
  return ownRoles;
}

beforeEach(() => {
  vi.clearAllMocks();
  storedAccess.roleMatrix = Permissions.RolesMatrix.Builtins.GlobalViewer;
  storedAccess.userGroupIds = ["north"];
  mocks.getCurrentUser.mockReturnValue({ id: AMARA.userId });
  // The list of all members can leave out some of their groups.
  mocks.readMembers.mockResolvedValue([AMARA]);
  mocks.readGroupIds.mockImplementation(readStoredGroupIds);
  mocks.readGroups.mockResolvedValue(WORKSPACE_GROUPS);
  mocks.readRole.mockImplementation(async () => {
    return storedAccess.roleMatrix;
  });
  mocks.save.mockImplementation(async ({ targetMatrix, userGroupIds }) => {
    storedAccess.roleMatrix = targetMatrix;
    storedAccess.userGroupIds = userGroupIds;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  onlineManager.setOnline(true);
});
