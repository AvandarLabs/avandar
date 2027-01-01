import { expect, it, vi } from "vitest";
import * as pageTypeClient from "@/clients/dataPages/changeDataPageType/changeDataPageType";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import {
  CHANGED,
  PAGE,
  OWN_ROW,
  SECOND_ROW,
  renderList,
  openMenu,
  openTypeChoices,
} from "./dataPageRowMenu.fixtures";

it("offers all five types with the current type checked even when the list has only one type", async () => {
  const { trigger } = renderList({});
  await openMenu(trigger);
  const choice = await openTypeChoices();

  expect(screen.getAllByRole("menuitemradio")).toHaveLength(5);
  expect(
    screen.getByRole("menuitemradio", { name: "Dashboard" }),
  ).toHaveAttribute("aria-checked", "true");
  fireEvent.click(choice);

  await waitFor(() => {
    return expect(
      vi
        .mocked(pageTypeClient.changeDataPageType)
        .mock.calls.map(([options]) => {
          return options;
        }),
    ).toEqual([{ dataPageId: PAGE.id, pageType: "article" }]);
  });
  expect(
    await screen.findByText("Type changed to Article or blog post"),
  ).toBeInTheDocument();
});

it("opens the type submenu to the left in RTL", async () => {
  const { trigger } = renderList({
    rows: [OWN_ROW],
    search: {},
    direction: "rtl",
  });
  await openMenu(trigger);
  const submenu = screen.getByRole("menuitem", { name: "Change type" });
  fireEvent.keyDown(submenu, { key: "ArrowLeft" });

  const choice = await screen.findByRole("menuitemradio", {
    name: "Dashboard",
  });
  expect(choice.closest("[data-position]")).toHaveAttribute(
    "data-position",
    "left-start",
  );
});

it("shows the pending type in the table and filter while the saved rows still share a type", async () => {
  const pending = Promise.withResolvers<{ status: "publishing" }>();
  vi.mocked(pageTypeClient.changeDataPageType).mockReturnValue(pending.promise);
  const secondDashboard = {
    ...SECOND_ROW,
    dataPage: { ...SECOND_ROW.dataPage, pageType: "dashboard" as const },
  };
  const { trigger } = renderList({ rows: [OWN_ROW, secondDashboard] });
  expect(
    screen.queryByRole("columnheader", { name: "Type" }),
  ).not.toBeInTheDocument();
  await openMenu(trigger);
  fireEvent.click(await openTypeChoices());

  expect(
    screen.getByRole("columnheader", { name: "Type" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("cell", { name: "Article or blog post" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("combobox", { name: "Type" }));
  expect(
    await screen.findByRole("option", {
      name: "Article or blog post (1)",
      hidden: true,
    }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("option", { name: "Dashboard (1)", hidden: true }),
  ).toBeInTheDocument();
  await act(() => {
    return pending.resolve({ status: "publishing" });
  });
});

it("keeps the edited row focused in the active filter until the saved type changes", async () => {
  const pending = Promise.withResolvers<typeof CHANGED>();
  vi.mocked(pageTypeClient.changeDataPageType).mockReturnValue(pending.promise);
  const { trigger, refreshRows } = renderList({
    rows: [OWN_ROW, SECOND_ROW],
    search: {
      type: "dashboard",
    },
  });
  trigger.focus();
  await openMenu(trigger);
  fireEvent.click(await openTypeChoices());

  expect(
    screen.getByRole("cell", { name: "Article or blog post" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Type" })).toHaveValue(
    "Dashboard (0)",
  );
  await waitFor(() => {
    return expect(trigger).toHaveFocus();
  });

  await act(() => {
    return pending.resolve(CHANGED);
  });
  refreshRows([
    {
      ...OWN_ROW,
      dataPage: { ...PAGE, pageType: "article", updatedAt: CHANGED.updatedAt },
    },
    SECOND_ROW,
  ]);

  expect(screen.queryByRole("link", { name: "Meals" })).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Show all pages" }),
  ).toBeInTheDocument();
});

it.each(["saved", "rejected"] as const)(
  "keeps the selected filter available while a change to the other existing type is %s",
  async (outcome) => {
    const pending = Promise.withResolvers<typeof CHANGED>();
    vi.mocked(pageTypeClient.changeDataPageType).mockReturnValue(
      pending.promise,
    );
    const articleRow = {
      ...SECOND_ROW,
      dataPage: { ...SECOND_ROW.dataPage, pageType: "article" as const },
    };
    const { client, trigger, refreshRows } = renderList({
      rows: [OWN_ROW, articleRow],
      search: {
        type: "dashboard",
      },
    });
    const refresh = Promise.withResolvers<void>();
    const invalidate = vi
      .spyOn(client, "invalidateQueries")
      .mockReturnValue(refresh.promise);
    expect(screen.getByRole("combobox", { name: "Type" })).toHaveValue(
      "Dashboard (1)",
    );
    trigger.focus();
    await openMenu(trigger);
    fireEvent.click(await openTypeChoices());

    expect(screen.getByRole("combobox", { name: "Type" })).toHaveValue(
      "Dashboard (0)",
    );
    expect(
      screen.getByRole("cell", { name: "Article or blog post" }),
    ).toBeInTheDocument();
    await waitFor(() => {
      return expect(trigger).toHaveFocus();
    });

    if (outcome === "saved") {
      await act(() => {
        return pending.resolve(CHANGED);
      });
      await waitFor(() => {
        return expect(invalidate).toHaveBeenCalledOnce();
      });
      expect(screen.getByRole("combobox", { name: "Type" })).toHaveValue(
        "Dashboard (0)",
      );
      refreshRows([
        {
          ...OWN_ROW,
          dataPage: {
            ...PAGE,
            pageType: "article",
            updatedAt: CHANGED.updatedAt,
          },
        },
        articleRow,
      ]);
      await act(() => {
        return refresh.resolve();
      });

      expect(
        screen.queryByRole("combobox", { name: "Type" }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Show all pages" }),
      ).toBeInTheDocument();
    } else {
      await act(() => {
        return pending.reject(new Error("request failed"));
      });

      await waitFor(() => {
        return expect(
          screen.getByRole("combobox", { name: "Type" }),
        ).toHaveValue("Dashboard (1)");
      });
      expect(
        screen.getByRole("cell", { name: "Dashboard" }),
      ).toBeInTheDocument();
      expect(trigger).toHaveFocus();
    }
  },
);
