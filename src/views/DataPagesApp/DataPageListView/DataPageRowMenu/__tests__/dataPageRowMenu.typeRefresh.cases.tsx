import { notifications } from "@mantine/notifications";
import { expect, it, vi } from "vitest";
import * as pageTypeClient from "@/clients/dataPages/changeDataPageType/changeDataPageType";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { act, fireEvent, screen, waitFor, within } from "@/test-utils";
import {
  CHANGED,
  PAGE,
  OWN_ROW,
  SECOND_ROW,
  renderList,
  openMenu,
  openTypeChoices,
} from "./dataPageRowMenu.fixtures";

it("keeps the new type visible during refresh and returns focus to the same row menu", async () => {
  const newerRow = { ...SECOND_ROW, lastEditedAt: "2026-03-02T12:00:00Z" };
  const { client, trigger, refreshRows } = renderList({
    rows: [OWN_ROW, newerRow],
  });
  const refresh = Promise.withResolvers<void>();
  const invalidate = vi
    .spyOn(client, "invalidateQueries")
    .mockReturnValue(refresh.promise);
  expect(screen.getAllByRole("row")[1]).toHaveTextContent("Another page");
  trigger.focus();
  await openMenu(trigger);
  const submenu = screen.getByRole("menuitem", { name: "Change type" });
  fireEvent.keyDown(submenu, { key: "ArrowRight" });
  fireEvent.click(
    await screen.findByRole("menuitemradio", { name: "Article or blog post" }),
  );

  await waitFor(() => {
    return expect(invalidate).toHaveBeenCalledWith({
      queryKey: DataPageClient.QueryKeys.getAll(),
    });
  });
  expect(
    screen.getByRole("cell", { name: "Article or blog post" }),
  ).toBeInTheDocument();
  await waitFor(() => {
    return expect(trigger).toHaveFocus();
  });

  refreshRows([
    newerRow,
    {
      ...OWN_ROW,
      dataPage: { ...PAGE, pageType: "article", updatedAt: CHANGED.updatedAt },
      lastEditedAt: "2026-03-03T12:00:00Z",
    },
  ]);
  await act(() => {
    return refresh.resolve();
  });

  expect(screen.getAllByRole("row")[1]).toHaveTextContent("Meals");
  expect(
    screen.getByRole("cell", { name: "Article or blog post" }),
  ).toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

it.each(["stale", "failed", "paused"] as const)(
  "lets the user choose again from the confirmed type while list refresh is %s",
  async (refreshState) => {
    const { client, trigger, refreshRows } = renderList({
      rows: [OWN_ROW, SECOND_ROW],
    });
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const refresh = Promise.withResolvers<void>();
    invalidate
      .mockReturnValueOnce(refresh.promise)
      .mockResolvedValue(undefined);
    await openMenu(trigger);
    const article = await openTypeChoices();
    await act(async () => {
      fireEvent.click(article);
    });
    await waitFor(() => {
      return expect(invalidate).toHaveBeenCalledOnce();
    });
    await act(() => {
      if (refreshState === "failed") {
        refresh.reject(new Error("List refresh failed"));
      } else if (refreshState === "stale") {
        refresh.resolve();
      }
    });
    refreshRows([{ ...OWN_ROW }, SECOND_ROW]);

    expect(
      screen.getByRole("cell", { name: "Article or blog post" }),
    ).toBeInTheDocument();
    await openMenu(trigger);
    expect(await openTypeChoices()).toHaveAttribute("aria-checked", "true");
    const dashboard = screen.getByRole("menuitemradio", { name: "Dashboard" });
    expect(dashboard).toHaveAttribute("aria-checked", "false");
    vi.mocked(pageTypeClient.changeDataPageType).mockRejectedValueOnce(
      new Error("Save failed"),
    );
    fireEvent.click(dashboard);

    await waitFor(() => {
      expect(
        vi.mocked(pageTypeClient.changeDataPageType).mock.lastCall?.[0],
      ).toEqual({
        dataPageId: PAGE.id,
        pageType: "dashboard",
      });
      expect(
        screen.getByRole("cell", { name: "Article or blog post" }),
      ).toBeInTheDocument();
    });
    await act(() => {
      return refresh.resolve();
    });
  },
);

it("shows a newer saved type when the authoritative row arrives", async () => {
  const { client, trigger, refreshRows } = renderList({
    rows: [OWN_ROW, SECOND_ROW],
  });
  const refresh = Promise.withResolvers<void>();
  vi.spyOn(client, "invalidateQueries").mockReturnValueOnce(refresh.promise);
  await openMenu(trigger);
  fireEvent.click(await openTypeChoices());
  expect(
    await screen.findByText("Type changed to Article or blog post"),
  ).toBeInTheDocument();

  const newerRow = {
    ...OWN_ROW,
    dataPage: { ...PAGE, updatedAt: "2026-03-02T12:00:00.000002Z" },
  };
  refreshRows([newerRow, SECOND_ROW]);
  expect(screen.getByRole("cell", { name: "Dashboard" })).toBeInTheDocument();

  refreshRows([OWN_ROW, SECOND_ROW]);
  expect(screen.getByRole("cell", { name: "Dashboard" })).toBeInTheDocument();
  await act(() => {
    return refresh.resolve();
  });
});

it.each([
  {
    publishing: true,
    title: "This page is being published. Try again when that is done.",
  },
  { publishing: false, title: "We couldn't change the page type. Try again." },
])(
  "restores the old type after the optimistic update fails with publishing=$publishing",
  async ({ publishing, title }) => {
    const pending = Promise.withResolvers<{ status: "publishing" }>();
    vi.mocked(pageTypeClient.changeDataPageType).mockReturnValue(
      pending.promise,
    );
    const { trigger } = renderList({ rows: [OWN_ROW, SECOND_ROW] });
    const meals = screen.getByRole("link", { name: "Meals" }).closest("tr");
    if (!meals) {
      throw new Error("The Meals row is missing");
    }
    await openMenu(trigger);
    fireEvent.click(await openTypeChoices());

    expect(
      within(meals).getByRole("cell", { name: "Article or blog post" }),
    ).toBeInTheDocument();
    await act(() => {
      if (publishing) {
        pending.resolve({ status: "publishing" });
      } else {
        pending.reject(new Error("request failed"));
      }
    });

    await waitFor(() => {
      return expect(notifications.show).toHaveBeenCalledWith(
        expect.objectContaining({ title, color: "red" }),
      );
    });
    expect(
      within(meals).getByRole("cell", { name: "Dashboard" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Type changed to Article or blog post"),
    ).not.toBeInTheDocument();
  },
);
