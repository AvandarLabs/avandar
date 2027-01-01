import { setupI18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { messages as arabicMessages } from "@/i18n/locales/ar/messages";
import { messages as swahiliMessages } from "@/i18n/locales/sw/messages";
import { fireEvent, render, screen, within } from "@/test-utils";
import { BadgeRow } from "../DataPageCard/BadgeRow";
import { makeDataPageRows } from "../makeDataPageRows/makeDataPageRows";
import { DataPageTable } from "./DataPageTable";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";
import type { DataPageDraftSummary } from "@/clients/dataPages/drafts/DataPageDraftClient/DataPageDraftClient";
import type { ComponentProps, ReactElement } from "react";

vi.mock("@tanstack/react-router", async (original) => {
  return {
    ...(await original<typeof import("@tanstack/react-router")>()),
    useNavigate: () => {
      return vi.fn();
    },
    useParams: () => {
      return { workspaceSlug: "acme" };
    },
    Link: ({
      children,
      params,
      ...props
    }: ComponentProps<"a"> & {
      params: { workspaceSlug: string; dataPageId: string };
    }) => {
      return (
        <a
          href={`/${params.workspaceSlug}/dashboards/edit/${params.dataPageId}`}
          {...props}
        >
          {children}
        </a>
      );
    },
  };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return undefined;
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace", ownerId: "workspace-owner" };
    },
  };
});

function renderTable(table: ReactElement) {
  const client = new QueryClient();
  return render(table, {
    wrapper: ({ children }) => {
      return (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      );
    },
  });
}

const rows = [
  {
    dataPage: {
      id: "a",
      pageType: "blank",
      visibility: "draft",
      description: "Details",
    },
    title: "",
    lastEditedAt: "2026-01-01T12:00:00Z",
    isMine: true,
  },
  {
    dataPage: { id: "b", pageType: "dashboard", visibility: "public" },
    title: "Second",
    lastEditedAt: "2026-01-02T12:00:00Z",
    isMine: false,
  },
] as [DataPageRow, DataPageRow];

describe("DataPageTable", () => {
  it("renders both offline labels in Arabic", () => {
    const i18n = setupI18n({ locale: "ar", messages: { ar: arabicMessages } });
    renderTable(
      <I18nProvider i18n={i18n}>
        <DataPageTable
          rows={rows}
          workspaceSlug="acme"
          search={{}}
          onSearch={vi.fn()}
          getOfflineStatus={(row) => {
            return row.dataPage.id === "a" ? "full" : "partial";
          }}
        />
      </I18nProvider>,
    );
    const table = screen.getByRole("table");
    expect(table).toHaveTextContent("جاهز للعمل دون اتصال");
    expect(table).toHaveTextContent("غير متصل جزئيًا");
  });

  it("describes offline availability in Swahili with list-specific wording", () => {
    const i18n = setupI18n({ locale: "sw", messages: { sw: swahiliMessages } });
    renderTable(
      <I18nProvider i18n={i18n}>
        <DataPageTable
          rows={rows}
          workspaceSlug="acme"
          search={{}}
          onSearch={vi.fn()}
          getOfflineStatus={(row) => {
            return row.dataPage.id === "a" ? "full" : "partial";
          }}
        />
        <BadgeRow
          dataPage={rows[0]!.dataPage}
          offlineStatus="full"
          isOwnedByCurrentUser
        />
        <BadgeRow
          dataPage={rows[1]!.dataPage}
          offlineStatus="partial"
          isOwnedByCurrentUser
        />
      </I18nProvider>,
    );
    const table = screen.getByRole("table");
    expect(table).toHaveTextContent("Iko tayari kutumika bila intaneti");
    expect(table).toHaveTextContent("Inapatikana kwa sehemu bila intaneti");
    expect(
      screen.getByText("Iko tayari mtandaoni", { exact: true }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Sehemu ya mtandaoni", { exact: true }),
    ).toBeInTheDocument();
  });

  it("shows links, facts and types and changes sort in the address", () => {
    const onSearch = vi.fn();
    renderTable(
      <DataPageTable
        rows={rows}
        workspaceSlug="acme"
        search={{}}
        onSearch={onSearch}
        getOfflineStatus={() => {
          return "none";
        }}
      />,
    );
    expect(screen.getByRole("link", { name: "Untitled page" })).toHaveAttribute(
      "href",
      "/acme/dashboards/edit/a",
    );
    expect(screen.getByText("Details")).toBeInTheDocument();
    expect(screen.getByText("Shared with you")).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "Type" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("No description has been added yet.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Title" }));
    expect(onSearch).toHaveBeenCalledWith({ sort: "title", order: "asc" });
  });

  it("lets the full edit timestamp open the same page without adding a tab stop", () => {
    const i18n = setupI18n({ locale: "en", messages: { en: {} } });
    const page = rows[1]!;
    renderTable(
      <I18nProvider i18n={i18n}>
        <DataPageTable
          rows={[page]}
          workspaceSlug="acme"
          search={{}}
          onSearch={vi.fn()}
          getOfflineStatus={() => {
            return "none";
          }}
        />
      </I18nProvider>,
    );

    const titleLink = screen.getByRole("link", { name: "Second" });
    const dateCell = screen.getByTitle(
      new Date(page.lastEditedAt).toLocaleString("en"),
    );
    const dateLink = within(dateCell).getByRole("link", { hidden: true });
    expect(dateLink).toHaveAttribute("href", titleLink.getAttribute("href"));
    expect(dateLink).toHaveAttribute("tabindex", "-1");
    expect(screen.getAllByRole("link")).toEqual([titleLink]);
    expect(dateCell).toHaveAccessibleName(/^Jan \d+/);
  });

  it("shows only one type without a type column and marks the active order", () => {
    const onSearch = vi.fn();
    const { rerender } = renderTable(
      <DataPageTable
        rows={[rows[0]]}
        workspaceSlug="acme"
        search={{}}
        onSearch={onSearch}
        getOfflineStatus={() => {
          return "none";
        }}
      />,
    );
    expect(screen.queryByRole("columnheader", { name: "Type" })).toBeNull();
    expect(
      screen.getByRole("columnheader", { name: "Title" }),
    ).not.toHaveAttribute("aria-sort");
    rerender(
      <DataPageTable
        rows={[rows[0]]}
        workspaceSlug="acme"
        search={{ sort: "title", order: "asc" }}
        onSearch={onSearch}
        getOfflineStatus={() => {
          return "none";
        }}
      />,
    );
    expect(screen.getByRole("columnheader", { name: /Title/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    fireEvent.click(screen.getByRole("button", { name: /Title/ }));
    expect(onSearch).toHaveBeenCalledWith({ sort: "title", order: "desc" });
  });
  it("keeps the type filter visible after filtering and offers a reset when no rows match", () => {
    const onSearch = vi.fn();
    renderTable(
      <DataPageTable
        rows={rows}
        workspaceSlug="acme"
        search={{ type: "article" }}
        onSearch={onSearch}
        getOfflineStatus={() => {
          return "none";
        }}
      />,
    );
    expect(screen.getByText("No pages of this type")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show all pages" }));
    expect(onSearch).toHaveBeenCalledWith({ type: undefined });
  });
  it.each([
    ["title", "ascending", "desc"],
    ["edited", "descending", "asc"],
  ] as const)(
    "uses the default order for %s when order is missing",
    (sort, aria, nextOrder) => {
      const onSearch = vi.fn();
      renderTable(
        <DataPageTable
          rows={rows}
          workspaceSlug="acme"
          search={{ sort }}
          onSearch={onSearch}
          getOfflineStatus={() => {
            return "none";
          }}
        />,
      );
      const heading = screen.getByRole("columnheader", {
        name: sort === "title" ? /Title/ : /Last edited/,
      });
      expect(heading).toHaveAttribute("aria-sort", aria);
      fireEvent.click(heading.querySelector("button")!);
      expect(onSearch).toHaveBeenCalledWith({ sort, order: nextOrder });
    },
  );
  it("hides type controls when only one type remains even with a stale filter", () => {
    const onSearch = vi.fn();
    renderTable(
      <DataPageTable
        rows={[rows[0]]}
        workspaceSlug="acme"
        search={{ type: "article" }}
        onSearch={onSearch}
        getOfflineStatus={() => {
          return "none";
        }}
      />,
    );
    expect(screen.queryByLabelText("Type")).toBeNull();
    expect(screen.getByText("No pages of this type")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show all pages" }));
    expect(onSearch).toHaveBeenCalledWith({ type: undefined });
  });
  it("offers the other sort direction on mobile", () => {
    const onSearch = vi.fn();
    renderTable(
      <DataPageTable
        rows={rows}
        workspaceSlug="acme"
        search={{ sort: "title" }}
        onSearch={onSearch}
        getOfflineStatus={() => {
          return "none";
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Descending" }));
    expect(onSearch).toHaveBeenCalledWith({ sort: "title", order: "desc" });
  });

  it("keeps type controls for a filtered list and clears the filter", async () => {
    const onSearch = vi.fn();
    renderTable(
      <DataPageTable
        rows={rows}
        workspaceSlug="acme"
        search={{ type: "blank" }}
        onSearch={onSearch}
        getOfflineStatus={() => {
          return "none";
        }}
      />,
    );
    expect(
      screen.getByRole("columnheader", { name: "Type" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Second" })).toBeNull();
    fireEvent.click(screen.getByRole("combobox", { name: "Type" }));
    fireEvent.click(
      await screen.findByRole("option", { name: "All types", hidden: true }),
    );
    expect(onSearch).toHaveBeenCalledWith({ type: undefined });
  });
  it("hides the type column when a selected type is the only remaining type", () => {
    renderTable(
      <DataPageTable
        rows={[rows[0]]}
        workspaceSlug="acme"
        search={{ type: "blank" }}
        onSearch={vi.fn()}
        getOfflineStatus={() => {
          return "none";
        }}
      />,
    );
    expect(screen.queryByRole("columnheader", { name: "Type" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Type" })).toBeNull();
  });
});

it.each(["", "   "])(
  "links a cleared or whitespace-only draft as Untitled page",
  (title) => {
    const dataPage = createPartialDoubleForTest<DataPage.T>({
      ...rows[0]!.dataPage,
      name: "Reader title",
      updatedAt: "2026-01-01",
      ownerId: "me",
    });
    const drafts = [
      { dataPageId: dataPage.id, title, updatedAt: "2026-01-02", revision: 1 },
    ] as DataPageDraftSummary[];
    const result = makeDataPageRows({
      dataPages: [dataPage],
      drafts,
      currentUserId: "me" as DataPage.T["ownerId"],
    });
    renderTable(
      <DataPageTable
        rows={result}
        workspaceSlug="acme"
        search={{}}
        onSearch={() => {}}
        getOfflineStatus={() => {
          return "none";
        }}
      />,
    );
    expect(screen.getByRole("link", { name: "Untitled page" })).toHaveAttribute(
      "href",
      "/acme/dashboards/edit/a",
    );
  },
);
