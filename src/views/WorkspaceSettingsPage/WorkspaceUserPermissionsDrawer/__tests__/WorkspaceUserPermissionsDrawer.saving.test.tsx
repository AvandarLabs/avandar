import { describe, expect, it } from "vitest";
import { Permissions } from "$/models/Permissions/Permissions";
import { MemberAccessConflictError } from "@/clients/permissions/MemberAccessConflictError";
import { MemberAccessPermissionError } from "@/clients/permissions/MemberAccessPermissionError";
import { WorkspaceMembershipNotFoundError } from "@/clients/permissions/WorkspaceMembershipNotFoundError";
import { fireEvent, screen, waitFor } from "@/test-utils";
import {
  addGroupWest,
  drawerMocks,
  getSaveButton,
  makeQueryClient,
  openDrawer,
  pickGlobalEditor,
  readStoredGroupIds,
  renderMemberList,
  renderMemberListToAmara,
  renderOwnRoles,
  saveAndClose,
  storedAccess,
} from "./WorkspaceUserPermissionsDrawer.fixtures";

const { GlobalEditor, GlobalViewer } = Permissions.RolesMatrix.Builtins;

async function _saveAndFail(): Promise<void> {
  fireEvent.click(await getSaveButton());
  await waitFor(() => {
    expect(drawerMocks.notifyError).toHaveBeenCalledOnce();
  });
}

describe("WorkspaceUserPermissionsDrawer saving", () => {
  it("keeps a role saved earlier when only a group changes afterwards", async () => {
    renderMemberList();
    await openDrawer();
    await pickGlobalEditor();
    await saveAndClose();
    expect(storedAccess.roleMatrix).toEqual(GlobalEditor);

    await openDrawer();
    await addGroupWest();
    await saveAndClose();

    expect(storedAccess).toEqual({
      roleMatrix: GlobalEditor,
      userGroupIds: ["north", "west"],
    });
  });

  it("keeps groups saved earlier when only the role changes afterwards", async () => {
    renderMemberList();
    await openDrawer();
    await addGroupWest();
    drawerMocks.readGroupIds.mockImplementation(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 200);
      });
      return readStoredGroupIds();
    });
    await saveAndClose();

    await openDrawer();
    await pickGlobalEditor();
    await saveAndClose();

    expect(storedAccess).toEqual({
      roleMatrix: GlobalEditor,
      userGroupIds: ["north", "west"],
    });
  });

  it("keeps a group that the list of all members leaves out", async () => {
    renderMemberList();
    await openDrawer();
    await saveAndClose();
    expect(storedAccess.userGroupIds).toEqual(["north"]);
  });

  it("applies a new role at once when people edit their own access", async () => {
    const ownRoles = renderMemberListToAmara();
    await openDrawer();
    await pickGlobalEditor();
    expect(ownRoles.current[0]).toEqual(GlobalViewer);
    await saveAndClose();

    await waitFor(() => {
      expect(ownRoles.current[0]).toEqual(GlobalEditor);
    });
  });

  it("says that the person is not a member when a save finds that out", async () => {
    drawerMocks.save.mockRejectedValue(new WorkspaceMembershipNotFoundError());
    renderMemberList();
    await openDrawer();
    fireEvent.click(await getSaveButton());

    await waitFor(() => {
      expect(drawerMocks.notifyError).toHaveBeenCalledWith({
        title: "Permissions not saved",
        message:
          "Amara is no longer a member of this workspace. To give them access, invite them again.",
      });
    });
  });

  it("names who can help when the person saving lacks permission", async () => {
    drawerMocks.save.mockRejectedValue(new MemberAccessPermissionError());
    renderMemberList();
    await openDrawer();
    fireEvent.click(await getSaveButton());

    await waitFor(() => {
      expect(drawerMocks.notifyError).toHaveBeenCalledWith({
        title: "Permissions not saved",
        message:
          "You do not have permission to change access for Amara. Ask a workspace settings administrator to make this change.",
      });
    });
  });

  it("claims no failure and no missing permission when access changed during the save", async () => {
    drawerMocks.save.mockRejectedValue(new MemberAccessConflictError());
    renderMemberList();
    await openDrawer();
    fireEvent.click(await getSaveButton());

    await waitFor(() => {
      expect(drawerMocks.notifyError).toHaveBeenCalledWith({
        title: "We could not confirm that the permissions were saved",
        message:
          "Someone may have changed access for Amara or deleted a group at the same time. Close this panel, then open it again to see what was saved.",
      });
    });
  });

  it("saves in the name of the person who is signed in", async () => {
    drawerMocks.getCurrentUser.mockReturnValue({ id: "signed-in" });
    renderMemberList();
    await openDrawer();
    await saveAndClose();
    expect(drawerMocks.save).toHaveBeenCalledWith(
      expect.objectContaining({ savedByUserId: "signed-in" }),
    );
  });

  it("gives the next step instead of the technical text when a save fails", async () => {
    drawerMocks.save.mockRejectedValue(
      new Error("violates row-level security"),
    );
    renderMemberList();
    await openDrawer();
    fireEvent.click(await getSaveButton());

    await waitFor(() => {
      expect(drawerMocks.notifyError).toHaveBeenCalledWith({
        title: "We could not confirm that the permissions were saved",
        message:
          "Some changes may be missing. Check your internet connection, then select Save changes again.",
      });
    });
    expect(await getSaveButton()).toBeEnabled();
  });

  it("takes a person who was removed off the list of members when a save fails", async () => {
    drawerMocks.save.mockRejectedValue(new MemberAccessConflictError());
    renderMemberList();
    await openDrawer();
    drawerMocks.readMembers.mockResolvedValue([]);
    fireEvent.click(await getSaveButton());

    await waitFor(() => {
      expect(screen.queryByText("Edit Amara")).toBeNull();
    });
  });

  it("uses people's own role as stored when a save of it fails partway", async () => {
    const queryClient = makeQueryClient();
    renderMemberListToAmara(queryClient);
    await openDrawer();
    await pickGlobalEditor();
    drawerMocks.save.mockImplementation(async ({ targetMatrix }) => {
      storedAccess.roleMatrix = targetMatrix;
      throw new Error("Server error");
    });
    await _saveAndFail();

    const ownRoles = renderOwnRoles(queryClient);
    await waitFor(() => {
      expect(ownRoles.current[0]).toEqual(GlobalEditor);
    });
  });

  it("saves the same choices when a failed save is tried again", async () => {
    drawerMocks.save.mockRejectedValueOnce(new Error("Server error"));
    renderMemberList();
    await openDrawer();
    await pickGlobalEditor();
    await addGroupWest();
    // The drawer hides the form while it waits for a read of the role.
    drawerMocks.readRole.mockImplementation(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 50);
      });
      return storedAccess.roleMatrix;
    });
    drawerMocks.readMembers.mockResolvedValue([]);
    await _saveAndFail();
    // Once the list has changed, every read that the failure caused has begun.
    await waitFor(() => {
      expect(screen.queryByText("Edit Amara")).toBeNull();
    });
    await saveAndClose();

    expect(storedAccess).toEqual({
      roleMatrix: GlobalEditor,
      userGroupIds: ["north", "west"],
    });
  });
});
