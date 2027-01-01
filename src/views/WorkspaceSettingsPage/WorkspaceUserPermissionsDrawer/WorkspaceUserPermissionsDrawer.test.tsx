import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { createElement, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Permissions } from "$/models/Permissions/Permissions";
import { WorkspaceMembershipNotFoundError } from "@/clients/permissions/WorkspaceMembershipNotFoundError";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { useUserAppRoles } from "@/hooks/permissions/useUserAppRoles/useUserAppRoles";
import { fireEvent, render, renderHook, screen, waitFor } from "@/test-utils";
import { WorkspaceUserPermissionsDrawer } from "@/views/WorkspaceSettingsPage/WorkspaceUserPermissionsDrawer/WorkspaceUserPermissionsDrawer";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions";
import type { User } from "$/models/User/User";
import type {
  MembershipId,
  UserProfileId,
  WorkspaceMemberProfile,
} from "$/models/User/UserProfile.types";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

type SaveParams = Readonly<{
  targetMatrix: UserAppRolesMatrix;
  userGroupIds: readonly string[];
}>;

const { readRoleMock, saveMock, notifyErrorMock } = vi.hoisted(() => {
  return {
    readRoleMock: vi.fn<() => Promise<UserAppRolesMatrix>>(),
    saveMock: vi.fn<(params: SaveParams) => Promise<void>>(),
    notifyErrorMock:
      vi.fn<(options: { title: string; message: string }) => void>(),
  };
});

vi.mock(
  "@/clients/permissions/PermissionsClientOperations",
  async (importOriginal) => {
    return {
      ...(await importOriginal<
        typeof import("@/clients/permissions/PermissionsClientOperations")
      >()),
      getMemberAppRoles: readRoleMock,
      saveMemberWorkspaceRoles: (_deps: unknown, params: SaveParams) => {
        return saveMock(params);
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
      getUserGroupsFromWorkspace: () => {
        return Promise.resolve([
          { id: "north", workspaceId: "workspace", name: "North", color: "" },
          { id: "west", workspaceId: "workspace", name: "West", color: "" },
        ]);
      },
    };
  },
);

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace" };
    },
  };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return { id: "member" };
    },
  };
});

vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: notifyErrorMock, notifySuccess: vi.fn() };
});

const { GlobalEditor, GlobalViewer } = Permissions.RolesMatrix.Builtins;

const AMARA: WorkspaceMemberProfile = {
  profileId: "profile" as UserProfileId,
  membershipId: "membership" as MembershipId,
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

let stored: { roleMatrix: UserAppRolesMatrix; userGroupIds: readonly string[] };

/** The list of members next to the drawer, with one member to edit. */
function MemberList(): JSX.Element {
  const [member, setMember] = useState<WorkspaceMemberProfile | null>(null);
  return (
    <>
      <button
        onClick={() => {
          setMember({
            ...AMARA,
            tags: stored.userGroupIds.map((id) => {
              return { id, name: id, color: "" };
            }),
          });
        }}
      >
        Edit Amara
      </button>
      <WorkspaceUserPermissionsDrawer
        isOpen={member !== null}
        onClose={() => {
          setMember(null);
        }}
        member={member}
        roleGroups={[]}
        roleGroupsFetching={false}
      />
    </>
  );
}

/** Uses the cache rules of the app, without its wait before a retry. */
function _makeQueryClient(): QueryClient {
  const { queries } = AvaQueryClient.getDefaultOptions();
  return new QueryClient({
    defaultOptions: { queries: { ...queries, retryDelay: 1 } },
  });
}

function _renderMemberList(queryClient = _makeQueryClient()): void {
  render(
    <QueryClientProvider client={queryClient}>
      <MemberList />
    </QueryClientProvider>,
  );
}

function _openDrawer(): void {
  fireEvent.click(screen.getByText("Edit Amara"));
}

function _getSaveButton(): Promise<HTMLElement> {
  return screen.findByRole("button", { name: "Save changes" });
}

async function _waitUntilClosed(): Promise<void> {
  await waitFor(() => {
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
  });
}

async function _closeDrawer(): Promise<void> {
  fireEvent.keyDown(await _getSaveButton(), { key: "Escape" });
  await _waitUntilClosed();
}

async function _addGroupWest(): Promise<void> {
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

describe("WorkspaceUserPermissionsDrawer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stored = { roleMatrix: GlobalViewer, userGroupIds: ["north"] };
    readRoleMock.mockImplementation(() => {
      return Promise.resolve(stored.roleMatrix);
    });
    saveMock.mockImplementation(({ targetMatrix, userGroupIds }) => {
      stored = { roleMatrix: targetMatrix, userGroupIds };
      return Promise.resolve();
    });
  });

  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it("keeps a role saved earlier when only a group changes afterwards", async () => {
    _renderMemberList();
    _openDrawer();
    fireEvent.click(await screen.findByRole("radio", { name: "Global Editor" }));
    fireEvent.click(await _getSaveButton());
    await _waitUntilClosed();
    expect(stored.roleMatrix).toEqual(GlobalEditor);

    _openDrawer();
    await _addGroupWest();
    fireEvent.click(await _getSaveButton());
    await _waitUntilClosed();

    expect(stored).toEqual({
      roleMatrix: GlobalEditor,
      userGroupIds: ["north", "west"],
    });
  });

  it("applies a new role at once when people edit their own access", async () => {
    const queryClient = _makeQueryClient();
    const { result: ownRoles } = renderHook(useUserAppRoles, {
      wrapper: ({ children }: { children: ReactNode }) => {
        return createElement(
          QueryClientProvider,
          { client: queryClient },
          children,
        );
      },
    });
    await waitFor(() => {
      expect(ownRoles.current[0]).toEqual(GlobalViewer);
    });
    _renderMemberList(queryClient);
    _openDrawer();
    fireEvent.click(await screen.findByRole("radio", { name: "Global Editor" }));
    fireEvent.click(await _getSaveButton());

    await waitFor(() => {
      expect(ownRoles.current[0]).toEqual(GlobalEditor);
    });
  });

  it("offers no editing until the role is read again", async () => {
    _renderMemberList();
    _openDrawer();
    await _closeDrawer();

    const reading = Promise.withResolvers<UserAppRolesMatrix>();
    readRoleMock.mockReturnValue(reading.promise);
    _openDrawer();
    await screen.findByText("Edit access for Amara");
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();

    reading.resolve(GlobalEditor);
    expect(
      await screen.findByRole("radio", { name: "Global Editor" }),
    ).toBeChecked();
  });

  it("opens on the last known role when the connection is gone", async () => {
    _renderMemberList();
    _openDrawer();
    await _closeDrawer();

    onlineManager.setOnline(false);
    readRoleMock.mockRejectedValue(new TypeError("Failed to fetch"));
    _openDrawer();

    expect(
      await screen.findByRole("radio", { name: "Global Viewer" }),
    ).toBeChecked();
  });

  it("says that the person is not a member when a save finds that out", async () => {
    saveMock.mockRejectedValue(new WorkspaceMembershipNotFoundError());
    _renderMemberList();
    _openDrawer();
    fireEvent.click(await _getSaveButton());

    await waitFor(() => {
      expect(notifyErrorMock).toHaveBeenCalledWith({
        title: "Permissions not saved",
        message:
          "Amara is no longer a member of this workspace. To give them access, invite them again.",
      });
    });
  });

  it("gives the next step instead of the technical text when a save fails", async () => {
    saveMock.mockRejectedValue(new Error("violates row-level security"));
    _renderMemberList();
    _openDrawer();
    fireEvent.click(await _getSaveButton());

    await waitFor(() => {
      expect(notifyErrorMock).toHaveBeenCalledWith({
        title: "We could not confirm that the permissions were saved",
        message:
          "Some changes may be missing. Check your internet connection, then select Save changes again.",
      });
    });
    expect(await _getSaveButton()).toBeEnabled();
  });
});
