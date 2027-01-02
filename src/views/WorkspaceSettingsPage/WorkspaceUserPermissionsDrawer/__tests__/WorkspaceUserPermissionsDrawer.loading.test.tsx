import { onlineManager } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { Permissions } from "$/models/Permissions/Permissions";
import { WorkspaceMembershipNotFoundError } from "@/clients/permissions/WorkspaceMembershipNotFoundError";
import { fireEvent, screen, waitFor } from "@/test-utils";
import {
  drawerMocks,
  findDrawerAlert,
  getSaveButton,
  openAndCloseDrawer,
  openDrawer,
  readStoredGroupIds,
  renderMemberList,
  setBrowserOnline,
  WORKSPACE_GROUPS,
} from "./WorkspaceUserPermissionsDrawer.fixtures";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions";

const { GlobalEditor } = Permissions.RolesMatrix.Builtins;

describe("WorkspaceUserPermissionsDrawer loading", () => {
  it("offers no editing until the role is read again", async () => {
    await openAndCloseDrawer();

    const reading = Promise.withResolvers<UserAppRolesMatrix>();
    drawerMocks.readRole.mockReturnValue(reading.promise);
    await openDrawer();
    await screen.findByText("Edit access for Amara");
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();

    reading.resolve(GlobalEditor);
    expect(
      await screen.findByRole("radio", { name: "Global Editor" }),
    ).toBeChecked();
  });

  it.each([
    ["there is no connection", setBrowserOnline],
    [
      "the read waits for a connection",
      (isOnline: boolean) => {
        onlineManager.setOnline(isOnline);
      },
    ],
  ])("opens on the last known role when %s", async (_reason, setOnline) => {
    await openAndCloseDrawer();
    setOnline(false);
    drawerMocks.readRole.mockRejectedValue(new TypeError("Failed to fetch"));
    drawerMocks.readGroupIds.mockRejectedValue(
      new TypeError("Failed to fetch"),
    );
    await openDrawer();

    expect(
      await screen.findByRole("radio", { name: "Global Viewer" }),
    ).toBeChecked();
  });

  it("stops offering to save once the connection returns, until access is read again", async () => {
    await openAndCloseDrawer();
    setBrowserOnline(false);
    drawerMocks.readRole.mockRejectedValue(new TypeError("Failed to fetch"));
    drawerMocks.readGroupIds.mockRejectedValue(
      new TypeError("Failed to fetch"),
    );
    await openDrawer();
    await getSaveButton();

    setBrowserOnline(true);
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();

    const reading = Promise.withResolvers<UserAppRolesMatrix>();
    drawerMocks.readRole.mockReturnValue(reading.promise);
    drawerMocks.readGroupIds.mockImplementation(readStoredGroupIds);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    });
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();

    reading.resolve(GlobalEditor);
    expect(await getSaveButton()).toBeEnabled();
    expect(screen.getByRole("radio", { name: "Global Editor" })).toBeChecked();
  });

  it.each([
    ["role", drawerMocks.readRole],
    ["groups", drawerMocks.readGroupIds],
  ])(
    "shows an error instead of the form when the %s cannot be read",
    async (_part, readMock) => {
      await openAndCloseDrawer();

      readMock.mockRejectedValue(new Error("violates row-level security"));
      await openDrawer();

      expect(await findDrawerAlert()).toHaveTextContent(
        /^We could not load access for AmaraTry again in a moment, or reach out to support if it keeps happening\.Try again$/,
      );
      expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();
    },
  );

  it("says to reconnect when there is no connection and nothing was read before", async () => {
    renderMemberList();
    await screen.findByText("Edit Amara");
    setBrowserOnline(false);
    drawerMocks.readRole.mockRejectedValue(new TypeError("Failed to fetch"));
    await openDrawer();

    expect(await findDrawerAlert()).toHaveTextContent(
      /^We could not load access for AmaraYou're offline\. Reconnect, then try again\.Try again$/,
    );
  });

  it("offers no editing until the list of groups is read", async () => {
    const reading = Promise.withResolvers<unknown[]>();
    drawerMocks.readGroups.mockReturnValue(reading.promise);
    renderMemberList();
    await openDrawer();
    await waitFor(() => {
      expect(drawerMocks.readRole).toHaveBeenCalled();
    });
    await expect(getSaveButton()).rejects.toThrow();

    reading.resolve(WORKSPACE_GROUPS);
    expect(await getSaveButton()).toBeEnabled();
  });

  it("shows an error, and reads the groups again, when the list of groups cannot be read", async () => {
    drawerMocks.readGroups.mockRejectedValue(new Error("Server error"));
    renderMemberList();
    await openDrawer();
    await findDrawerAlert();
    expect(screen.queryByRole("button", { name: "Save changes" })).toBeNull();

    drawerMocks.readGroups.mockResolvedValue(WORKSPACE_GROUPS);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await getSaveButton()).toBeEnabled();
  });

  it("shows the current role when a second try can read it", async () => {
    await openAndCloseDrawer();
    drawerMocks.readRole.mockRejectedValue(new Error("Server error"));
    await openDrawer();
    const retryButton = await screen.findByRole("button", {
      name: "Try again",
    });

    drawerMocks.readRole.mockResolvedValue(GlobalEditor);
    fireEvent.click(retryButton);

    expect(
      await screen.findByRole("radio", { name: "Global Editor" }),
    ).toBeChecked();
  });

  it("says that the person is not a member when the read finds that out", async () => {
    renderMemberList();
    drawerMocks.readRole.mockRejectedValue(
      new WorkspaceMembershipNotFoundError(),
    );
    await openDrawer();

    expect(await findDrawerAlert()).toHaveTextContent(
      /^Amara is no longer a member of this workspaceTo give them access, invite them again\.$/,
    );
  });
});
