import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { DataPageTable } from "./DataPageTable";
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";

vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  Link: ({ children, params, ...props }: any) => <a href={`/${params.workspaceSlug}/dashboards/edit/${params.dataPageId}`} {...props}>{children}</a>,
}));

const rows = [
  { dataPage: { id: "a", pageType: "blank", visibility: "draft", description: "Details" }, title: "", lastEditedAt: "2026-01-01T12:00:00Z", isMine: true },
  { dataPage: { id: "b", pageType: "dashboard", visibility: "public" }, title: "Second", lastEditedAt: "2026-01-02T12:00:00Z", isMine: false },
] as DataPageRow[];

describe("DataPageTable", () => {
  it("shows links, facts and types and changes sort in the address", () => {
    const onSearch = vi.fn();
    render(<DataPageTable rows={rows} workspaceSlug="acme" search={{}} onSearch={onSearch} getOfflineStatus={() => "none"} />);
    expect(screen.getByRole("link", { name: "Untitled page" })).toHaveAttribute("href", "/acme/dashboards/edit/a");
    expect(screen.getByText("Details")).toBeInTheDocument();
    expect(screen.getByText("Shared with you")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Type" })).toBeInTheDocument();
    expect(screen.queryByText("No description has been added yet.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Title" }));
    expect(onSearch).toHaveBeenCalledWith({ sort: "title", order: "asc" });
  });
  it("shows only one type without a type column and marks the active order", () => {
    const onSearch = vi.fn();
    const { rerender } = render(<DataPageTable rows={[rows[0]]} workspaceSlug="acme" search={{}} onSearch={onSearch} getOfflineStatus={() => "none"} />);
    expect(screen.queryByRole("columnheader", { name: "Type" })).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Title" })).not.toHaveAttribute("aria-sort");
    rerender(<DataPageTable rows={[rows[0]]} workspaceSlug="acme" search={{ sort: "title", order: "asc" }} onSearch={onSearch} getOfflineStatus={() => "none"} />);
    expect(screen.getByRole("columnheader", { name: /Title/ })).toHaveAttribute("aria-sort", "ascending");
    fireEvent.click(screen.getByRole("button", { name: /Title/ }));
    expect(onSearch).toHaveBeenCalledWith({ sort: "title", order: "desc" });
  });
  it("keeps the type filter visible after filtering and offers a reset when no rows match", () => {
    const onSearch = vi.fn();
    render(<DataPageTable rows={rows} workspaceSlug="acme" search={{ type: "article" }} onSearch={onSearch} getOfflineStatus={() => "none"} />);
    expect(screen.getByText("No pages of this type")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show all pages" }));
    expect(onSearch).toHaveBeenCalledWith({ type: undefined });
  });
});
