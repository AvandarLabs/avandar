import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@/test-utils";
import {
  buildDetail,
  createListing,
  getFactValue,
  NYC_DRIVE,
  renderDetail,
} from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/__tests__/DataCatalogListingDetail.fixtures";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";

describe("DataCatalogListingDetail (metadata, links, and technical details)", () => {
  it("labels each organization level with the drive's name for it", () => {
    renderDetail({
      listing: createListing({
        organization2Name: "Taxi and Limousine Commission (TLC)",
      }),
      drive: NYC_DRIVE,
    });

    expect(getFactValue("City")).toBe("City of New York");
    expect(getFactValue("Agency")).toBe("Taxi and Limousine Commission (TLC)");
  });

  it("labels organization levels Organization and Level {n} without a drive", () => {
    renderDetail({
      listing: createListing({
        organization1Name: "World Bank",
        organization3Name: "Development Data Group",
      }),
    });

    expect(getFactValue("Organization")).toBe("World Bank");
    expect(getFactValue("Level 3")).toBe("Development Data Group");
  });

  it("joins the organizations and the update date in the line under the title", () => {
    renderDetail({
      listing: createListing({
        organization2Name: "Taxi and Limousine Commission (TLC)",
        dateOfLastUpdate: "2026-11-06T12:00:00Z",
      }),
    });

    expect(
      screen.getByText(
        "Taxi and Limousine Commission (TLC) · City of New York · Updated Nov 6, 2026",
      ),
    ).toBeInTheDocument();
  });

  it("calls onSelectTopic with a clicked topic", () => {
    const onSelectTopic = vi.fn();
    renderDetail({
      listing: createListing({ domains: ["Transportation"] }),
      onSelectTopic,
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Show datasets in Transportation" }),
    );

    expect(onSelectTopic).toHaveBeenCalledWith("Transportation");
  });

  it("calls onAddKeyword with a clicked keyword", () => {
    const onAddKeyword = vi.fn();
    renderDetail({
      listing: createListing({ tags: ["fhv", "taxi"] }),
      onAddKeyword,
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Show datasets tagged taxi" }),
    );

    expect(onAddKeyword).toHaveBeenCalledWith("taxi");
  });

  it("shows the first eight keywords until more are asked for", () => {
    renderDetail({
      listing: createListing({
        tags: ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"],
      }),
    });

    expect(
      screen.queryByRole("button", { name: "Show datasets tagged i" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Show 2 more" }),
    ).toBeInTheDocument();
  });

  it("folds the keywords again when another listing opens", () => {
    const tags = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
    const { rerender } = renderDetail({ listing: createListing({ tags }) });
    fireEvent.click(screen.getByRole("button", { name: "Show 2 more" }));

    rerender(
      buildDetail({
        listing: createListing({
          id: "listing-other" as DataCatalogListing.Id,
          tags,
        }),
      }),
    );

    expect(
      screen.getByRole("button", { name: "Show 2 more" }),
    ).toBeInTheDocument();
  });

  it("omits a group with no facts along with its title", () => {
    renderDetail({ listing: createListing() });

    expect(
      screen.queryByRole("heading", { name: "Source" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "About" }),
    ).not.toBeInTheDocument();
  });

  it("names the Original link by its host", () => {
    renderDetail({
      listing: createListing({
        sourceUrl: "https://data.cityofnewyork.us/Transportation/fhv/8wbx",
      }),
    });

    expect(
      screen.getByRole("link", { name: "data.cityofnewyork.us" }),
    ).toHaveAttribute(
      "href",
      "https://data.cityofnewyork.us/Transportation/fhv/8wbx",
    );
  });

  it("labels the Download link with the listing's format", () => {
    renderDetail({
      listing: createListing({
        sourceDownloadUrl: "https://data.cityofnewyork.us/fhv.csv",
      }),
    });

    expect(screen.getByRole("link", { name: "CSV" })).toHaveAttribute(
      "href",
      "https://data.cityofnewyork.us/fhv.csv",
    );
  });

  it("keeps the technical details hidden until they are opened", async () => {
    renderDetail({
      listing: createListing({
        pipelineName: "socrata",
        pipelineRunId: "run-42",
      }),
    });
    const toggle = screen.getByRole("button", { name: "Technical details" });

    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("socrata")).not.toBeVisible();

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    // The disclosure opens on the next animation frame.
    await waitFor(() => {
      expect(screen.getByText("socrata")).toBeVisible();
    });
  });

  it("shows what else the source says rather than the listing's metadata", async () => {
    renderDetail({
      listing: createListing({
        additionalSourceMetadata: { resource: { id: "8wbx-tsch" } },
        metadata: { ignored: true },
      }),
    });

    fireEvent.click(screen.getByRole("button", { name: "Technical details" }));

    expect(
      await screen.findByRole("figure", { name: "More from the source" }),
    ).toHaveTextContent('"id": "8wbx-tsch"');
  });
});
