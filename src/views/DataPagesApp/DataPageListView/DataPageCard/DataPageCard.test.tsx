import { describe, expect, it } from "vitest";
import { render, screen } from "@/test-utils";
import { DataPageCard } from "@/views/DataPagesApp/DataPageListView/DataPageCard/DataPageCard";
import type { DataPage } from "$/models/DataPage/DataPage";

function makeDataPage(visibility: DataPage.Visibility): DataPage.T {
  return {
    id: "11111111-2222-4333-8444-555555555555",
    name: "Q3 Revenue",
    description: undefined,
    visibility,
    updatedAt: "2026-08-01T00:00:00Z",
  } as DataPage.T;
}

describe("DataPageCard", () => {
  it("badges a dashboard someone else owns", () => {
    render(
      <DataPageCard
        dataPage={makeDataPage("draft")}
        isOwnedByCurrentUser={false}
      />,
    );
    expect(screen.getByText("Shared with you")).toBeInTheDocument();
  });

  it("does not badge your own dashboards, which would be noise on every card", () => {
    render(
      <DataPageCard dataPage={makeDataPage("draft")} isOwnedByCurrentUser />,
    );
    expect(screen.queryByText("Shared with you")).toBeNull();
  });

  it("badges a workspace-published dashboard", () => {
    render(
      <DataPageCard
        dataPage={makeDataPage("workspace")}
        isOwnedByCurrentUser
      />,
    );
    expect(screen.getByText("Published to workspace")).toBeInTheDocument();
  });

  it("badges a public dashboard, and both badges compose", () => {
    render(
      <DataPageCard
        dataPage={makeDataPage("public")}
        isOwnedByCurrentUser={false}
      />,
    );
    expect(screen.getByText("Public")).toBeInTheDocument();
    expect(screen.getByText("Shared with you")).toBeInTheDocument();
  });
});
