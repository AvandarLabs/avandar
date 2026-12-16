import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@/test-utils";
import {
  createListing,
  renderDetail,
} from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/__tests__/DataCatalogListingDetail.fixtures";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";

describe("DataCatalogListingDetail (preview, companions, and expansion)", () => {
  it("shows the listing's first rows, saying the preview holds only those", () => {
    renderDetail({
      listing: createListing(),
      preview: {
        preview: {
          columnNames: ["country"],
          dateColumnNames: [],
          rows: Array.from({ length: 200 }, () => {
            return { country: "Chad" };
          }),
        },
        isLoading: false,
        isError: false,
        isAvailable: true,
      },
    });

    expect(screen.getByText("Data preview")).toBeInTheDocument();
    expect(screen.getByText("First 200 rows")).toBeInTheDocument();
    expect(
      screen.getByText(
        "This preview shows only the first 200 rows of the dataset.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the preview after date column names were saved and read back as JSON", () => {
    // A Set becomes {} in the persisted query cache. That is what the grid
    // reads the next time this listing is opened.
    const storedPreview = JSON.parse(
      JSON.stringify({
        columnNames: ["boro_name"],
        dateColumnNames: new Set<string>(),
        rows: [{ boro_name: "Bronx" }],
      }),
    );
    renderDetail({
      listing: createListing({ displayName: "Borough boundaries" }),
      preview: {
        preview: storedPreview,
        isLoading: false,
        isError: false,
        isAvailable: true,
      },
    });

    expect(screen.getByText("Data preview")).toBeInTheDocument();
    expect(screen.getByText("First 1 rows")).toBeInTheDocument();
  });

  it("shows the preview when date column names are a list", () => {
    renderDetail({
      listing: createListing(),
      preview: {
        preview: {
          columnNames: ["boro_name", "report_date"],
          dateColumnNames: ["report_date"],
          rows: [{ boro_name: "Bronx", report_date: Date.UTC(2022, 0, 1) }],
        },
        isLoading: false,
        isError: false,
        isAvailable: true,
      },
    });

    expect(screen.getByText("Data preview")).toBeInTheDocument();
    expect(screen.getByText("First 1 rows")).toBeInTheDocument();
  });

  it("leaves the preview out for a listing with no data to read", () => {
    renderDetail({ listing: createListing({ isWorkspaceLoadable: false }) });

    expect(screen.queryByText("Data preview")).toBeNull();
  });

  it("says an unloadable listing whose source has no rows has no data yet", () => {
    renderDetail({
      listing: createListing({
        isWorkspaceLoadable: false,
        metadata: { row_count: 0 },
      }),
    });

    expect(screen.getByText("This dataset has no data yet")).toBeVisible();
    expect(
      screen.queryByText("Avandar can't add this kind of dataset yet."),
    ).toBeNull();
  });

  it("says an unloadable listing with rows is a kind Avandar can't add yet", () => {
    renderDetail({
      listing: createListing({
        isWorkspaceLoadable: false,
        metadata: { row_count: 12 },
      }),
    });

    expect(
      screen.getByText("Avandar can't add this kind of dataset yet."),
    ).toBeVisible();
  });

  it("shows the listings recommended with it after its columns", () => {
    renderDetail({
      listing: createListing(),
      companions: [
        {
          catalogListingId: "listing-country" as DataCatalogListing.Id,
          displayName: "Country (GHO dimension values)",
          isWorkspaceLoadable: true,
          isInvalid: false,
          kind: "lookup",
          joinOn: [{ column: "SpatialDim", companionColumn: "Code" }],
          isInWorkspace: false,
        },
      ],
    });

    const columnsHeading = screen.getByText("Columns");
    const recommendedHeading = screen.getByText(
      "Recommended with this dataset",
    );
    expect(
      columnsHeading.compareDocumentPosition(recommendedHeading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("opens the listing in full screen from the expand button", () => {
    const onExpand = vi.fn();
    renderDetail({ listing: createListing(), onExpand });

    fireEvent.click(
      screen.getByRole("button", { name: "Open in full screen" }),
    );

    expect(onExpand).toHaveBeenCalledOnce();
  });

  it("drops the expand button once expanded", () => {
    renderDetail({
      listing: createListing(),
      onExpand: vi.fn(),
      isExpanded: true,
    });

    expect(
      screen.queryByRole("button", { name: "Open in full screen" }),
    ).toBeNull();
  });
});
