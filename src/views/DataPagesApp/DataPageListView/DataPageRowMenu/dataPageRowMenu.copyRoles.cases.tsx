import { expect, it } from "vitest";
import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import {
  ACCOUNT,
  makeDataPageRoles,
  mocks,
  openMenu,
  OWN_ROW,
  renderList,
  SHARED_ROW,
  WORKSPACE,
} from "./dataPageRowMenu.fixtures";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions";

async function _closeMenu(trigger: HTMLElement): Promise<void> {
  fireEvent.click(trigger);
  await waitFor(() => {
    return expect(
      screen.queryByRole("menuitem", { name: "Open" }),
    ).not.toBeInTheDocument();
  });
}

it("offers Copy on reopening after the workspace role is upgraded", async () => {
  mocks.canCreateDataPage = false;
  const { trigger } = renderList({ rows: [SHARED_ROW] });
  await openMenu(trigger);
  await waitFor(() => {
    return expect(
      screen.getByRole("menuitem", { name: "Change type" }),
    ).toBeEnabled();
  });
  expect(
    screen.queryByRole("menuitem", { name: "Make a copy" }),
  ).not.toBeInTheDocument();

  await _closeMenu(trigger);
  mocks.canCreateDataPage = true;
  await openMenu(trigger);

  await waitFor(() => {
    return expect(
      screen.getByRole("menuitem", { name: "Make a copy" }),
    ).toBeEnabled();
  });
  expect(screen.getByRole("menuitem", { name: "Change type" })).toBeEnabled();
});

it("hides Copy through a workspace role downgrade on reopening", async () => {
  const { client, refreshRows, trigger } = renderList({});
  await openMenu(trigger);
  await waitFor(() => {
    return expect(
      screen.getByRole("menuitem", { name: "Make a copy" }),
    ).toBeEnabled();
  });

  await _closeMenu(trigger);
  const downgrade = Promise.withResolvers<UserAppRolesMatrix>();
  mocks.getMemberRoles.mockReturnValueOnce(downgrade.promise);
  await openMenu(trigger);
  try {
    expect(
      screen.queryByRole("menuitem", { name: "Make a copy" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Change type" })).toBeEnabled();
  } finally {
    await act(async () => {
      downgrade.resolve(makeDataPageRoles(false));
    });
  }
  expect(mocks.getMemberRoles).toHaveBeenCalledTimes(2);
  const roleKey = PermissionsClient.QueryKeys.getMemberAppRoles({
    workspaceId: WORKSPACE,
    userId: ACCOUNT,
  });
  await waitFor(() => {
    return expect(client.getQueryData(roleKey)).toEqual(
      makeDataPageRoles(false),
    );
  });
  refreshRows([OWN_ROW]);
  expect(
    screen.queryByRole("menuitem", { name: "Make a copy" }),
  ).not.toBeInTheDocument();
});
