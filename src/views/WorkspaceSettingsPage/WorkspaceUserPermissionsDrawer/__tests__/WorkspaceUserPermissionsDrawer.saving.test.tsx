import { describe, expect, it } from "vitest";
import { Permissions } from "$/models/Permissions/Permissions";
import { WorkspaceMembershipNotFoundError } from "@/clients/permissions/WorkspaceMembershipNotFoundError";
import { fireEvent, waitFor } from "@/test-utils";
import { SupabaseFixtures } from "@/test-utils/__tests__/SupabaseFixtures";
import {
  addGroupWest,
  drawerMocks,
  getSaveButton,
  openDrawer,
  pickGlobalEditor,
  readStoredMembers,
  renderMemberList,
  renderMemberListToAmara,
  saveAndClose,
  storedAccess,
} from "./WorkspaceUserPermissionsDrawer.fixtures";

const { GlobalEditor, GlobalViewer } = Permissions.RolesMatrix.Builtins;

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
    drawerMocks.readMembers.mockImplementation(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 200);
      });
      return readStoredMembers();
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
    drawerMocks.save.mockRejectedValue(
      SupabaseFixtures.createPostgrestError({
        code: "42501",
        message: "violates row-level security",
        details: "",
        hint: "",
      }),
    );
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
});
