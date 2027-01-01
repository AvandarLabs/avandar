import { notifyManager } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { PermissionsClient } from "@/clients/permissions/PermissionsClient";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import * as rowMenu from "../DataPageRowMenu";
import {
  ACCOUNT,
  makeDataPageRoles,
  mocks,
  openMenu,
  OWN_ROW,
  renderList,
  SECOND_ROW,
  SHARED_ROW,
  WORKSPACE,
} from "./dataPageRowMenu.fixtures";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { UserAppRolesMatrix } from "$/models/Permissions/Permissions";

const ROLE_KEY = PermissionsClient.QueryKeys.getMemberAppRoles({
  workspaceId: WORKSPACE,
  userId: ACCOUNT,
});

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

it("removes Copy once a workspace role downgrade is confirmed on reopening", async () => {
  const { trigger } = renderList({});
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
      screen.getByRole("menuitem", { name: "Make a copy" }),
    ).toBeDisabled();
    expect(screen.getByRole("menuitem", { name: "Change type" })).toBeEnabled();
  } finally {
    await act(async () => {
      downgrade.resolve(makeDataPageRoles(false));
    });
  }
  expect(mocks.getMemberRoles).toHaveBeenCalledTimes(2);
  await waitFor(() => {
    return expect(
      screen.queryByRole("menuitem", { name: "Make a copy" }),
    ).not.toBeInTheDocument();
  });
});

const SOURCE_ROWS = [
  { source: "owned", row: OWN_ROW },
  { source: "shared", row: SHARED_ROW },
];

it.each(SOURCE_ROWS)(
  "keeps Copy in place and disabled for a $source page until the workspace role is confirmed",
  async ({ row }) => {
    const role = Promise.withResolvers<UserAppRolesMatrix>();
    mocks.getMemberRoles.mockReturnValueOnce(role.promise);
    const { trigger } = renderList({ rows: [row] });
    const open = await openMenu(trigger);
    await waitFor(() => {
      return expect(
        screen.getByRole("menuitem", { name: "Change type" }),
      ).toBeEnabled();
    });
    try {
      const copy = screen.getByRole("menuitem", { name: "Make a copy" });
      expect(screen.getAllByRole("menuitem").slice(0, 2)).toEqual([open, copy]);
      expect(copy).toBeDisabled();
    } finally {
      await act(() => {
        role.resolve(makeDataPageRoles(true));
      });
    }
    await waitFor(() => {
      return expect(
        screen.getByRole("menuitem", { name: "Make a copy" }),
      ).toBeEnabled();
    });
  },
);

it.each([
  { source: "owned", row: OWN_ROW, hasCachedRoles: true },
  { source: "shared", row: SHARED_ROW, hasCachedRoles: true },
  { source: "owned", row: OWN_ROW, hasCachedRoles: false },
])(
  "keeps Copy disabled for a $source page after a workspace role request fails (cached role: $hasCachedRoles)",
  async ({ row, hasCachedRoles }) => {
    mocks.getMemberRoles.mockRejectedValueOnce(new Error("request failed"));
    const { client, trigger } = renderList({ rows: [row], hasCachedRoles });
    await openMenu(trigger);
    await waitFor(() => {
      expect(client.getQueryState(ROLE_KEY)?.status).toBe("error");
      expect(
        screen.getByRole("menuitem", { name: "Change type" }),
      ).toBeEnabled();
    });
    expect(
      screen.getByRole("menuitem", { name: "Make a copy" }),
    ).toBeDisabled();
  },
);

it("shows Copy disabled while the first workspace role request is pending", async () => {
  const role = Promise.withResolvers<UserAppRolesMatrix>();
  mocks.getMemberRoles.mockReturnValueOnce(role.promise);
  const { trigger } = renderList({ hasCachedRoles: false });
  await openMenu(trigger);
  try {
    expect(
      screen.getByRole("menuitem", { name: "Make a copy" }),
    ).toBeDisabled();
  } finally {
    await act(() => {
      role.resolve(makeDataPageRoles(false));
    });
  }
  await waitFor(() => {
    return expect(
      screen.queryByRole("menuitem", { name: "Make a copy" }),
    ).not.toBeInTheDocument();
  });
});

it("shows Copy disabled offline before a workspace role is known", async () => {
  mocks.online = false;
  const { trigger } = renderList({ hasCachedRoles: false });
  await openMenu(trigger);

  expect(screen.getByRole("menuitem", { name: "Make a copy" })).toBeDisabled();
});

it("does not rerender closed row menus when the open menu refreshes the workspace role", async () => {
  mocks.canCreateDataPage = false;
  const role = Promise.withResolvers<UserAppRolesMatrix>();
  mocks.getMemberRoles.mockReturnValueOnce(role.promise);
  const menu = vi.spyOn(rowMenu, "DataPageRowMenu");
  const closedRenders = (): string[] => {
    return menu.mock.calls.flatMap(([{ row }]) => {
      return row.title === OWN_ROW.title ? [] : [row.title];
    });
  };
  const otherRows = Array.from({ length: 199 }, (_, index) => {
    return {
      ...OWN_ROW,
      title: `Page ${index}`,
      dataPage: { ...OWN_ROW.dataPage, id: `page-${index}` as DataPage.Id },
    };
  });
  const { client, trigger } = renderList({ rows: [OWN_ROW, ...otherRows] });
  expect(new Set(closedRenders()).size).toBe(199);
  menu.mockClear();

  await openMenu(trigger);
  expect(client.getQueryState(ROLE_KEY)?.fetchStatus).toBe("fetching");
  await act(async () => {
    await new Promise<void>((resolve) => {
      notifyManager.schedule(resolve);
    });
  });
  const pending = closedRenders();
  menu.mockClear();
  await act(() => {
    role.resolve(makeDataPageRoles(true));
  });
  await waitFor(() => {
    return expect(
      screen.getByRole("menuitem", { name: "Make a copy" }),
    ).toBeEnabled();
  });
  expect({ pending, resolved: closedRenders() }).toEqual({
    pending: [],
    resolved: [],
  });
});

it("shows the latest cached grant when a row menu first opens", async () => {
  mocks.canCreateDataPage = false;
  const { client } = renderList({ rows: [OWN_ROW, SECOND_ROW] });
  await act(() => {
    client.setQueryData(ROLE_KEY, makeDataPageRoles(true));
  });
  const role = Promise.withResolvers<UserAppRolesMatrix>();
  mocks.getMemberRoles.mockReturnValueOnce(role.promise);
  await openMenu(screen.getByRole("button", { name: "More for Another page" }));

  try {
    expect(
      screen.getByRole("menuitem", { name: "Make a copy" }),
    ).toBeDisabled();
    expect(mocks.getMemberRoles).toHaveBeenCalledOnce();
  } finally {
    await act(() => {
      role.resolve(makeDataPageRoles(true));
    });
  }
});
