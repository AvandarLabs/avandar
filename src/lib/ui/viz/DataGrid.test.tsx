import { screen, waitFor } from "@testing-library/react";
import { AllCommunityModule, ModuleRegistry } from "ag-grid-community";
import { describe, expect, it } from "vitest";
import { DataGrid } from "@/lib/ui/viz/DataGrid";
import { ColumnCodesContext } from "@/lib/ui/viz/DataGridColumnTitle/ColumnCodesContext";
import { DataGridColumnTitle } from "@/lib/ui/viz/DataGridColumnTitle/DataGridColumnTitle";
import { render } from "@/test-utils";
import type { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes";
import type { GridApi } from "ag-grid-community";

ModuleRegistry.registerModules([AllCommunityModule]);

describe("DataGrid", () => {
  it("renders a column title through the truncated title component", async () => {
    let gridApi: GridApi | undefined;
    render(
      <DataGrid
        columnNames={["county_of_residence"]}
        data={[{ county_of_residence: "Travis" }]}
        onGridReady={(event) => {
          gridApi = event.api;
        }}
      />,
    );

    await waitFor(() => {
      expect(gridApi).toBeDefined();
    });

    const columnDef = gridApi?.getColumn("county_of_residence")?.getColDef();
    expect(columnDef?.headerComponentParams?.innerHeaderComponent).toBe(
      DataGridColumnTitle,
    );
    expect(columnDef?.headerTooltip).toBeUndefined();
    expect(screen.getByText("county_of_residence")).toBeInTheDocument();
  });

  it("puts a code-list tag on a column title that has one", async () => {
    const codes: ColumnCodes.T = {
      direction: "decode",
      pairs: [
        { code: "1", label: "Male", acceptedSpellings: [], isMissing: false },
      ],
      description: undefined,
      datasetColumnId: "gender-column",
      dictionaryId: "dictionary-1",
      dictionaryName: "NYS codes",
      entryName: "sex",
      codeListName: "Sex (1/2/9)",
      isOrdered: false,
      mode: "reference",
      keepsOriginal: false,
      isPinned: false,
      appliedDictionaryVersion: 1,
      currentDictionaryVersion: 1,
      isSourceDeleted: false,
    };
    render(
      <ColumnCodesContext.Provider value={new Map([["GENDER", codes]])}>
        <DataGrid
          columnNames={["GENDER", "county"]}
          data={[{ GENDER: 1, county: "Kings" }]}
        />
      </ColumnCodesContext.Provider>,
    );

    expect(
      await screen.findByRole("button", { name: "Code list for GENDER" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Code list for county" }),
    ).toBeNull();
  });

  it("keeps unrelated grids at 500px default height", () => {
    const { container } = render(
      <DataGrid columnNames={["name"]} data={[{ name: "A" }]} />,
    );
    const wrapper = container.querySelector(
      '[style*="display: flex"]',
    ) as HTMLElement;
    expect(wrapper.style.height).toBe("500px");
  });

  it("fits dashboard tables to displayed rows and hides pager at <=50 rows or pagination=false", async () => {
    const { container, rerender } = render(
      <DataGrid
        columnNames={["name"]}
        data={[{ name: "A" }]}
        fitDashboardRows={true}
      />,
    );
    const wrapper = container.querySelector(
      '[style*="display: flex"]',
    ) as HTMLElement;
    expect(Number.parseInt(wrapper.style.height, 10)).toBeLessThan(200);
    expect(
      container.querySelector(".ag-paging-panel:not(.ag-hidden)"),
    ).toBeNull();

    const fiftyOneRows = Array.from({ length: 51 }, (_v, idx) => {
      return { name: `Row ${idx}` };
    });
    rerender(
      <DataGrid
        columnNames={["name"]}
        data={fiftyOneRows}
        fitDashboardRows={true}
      />,
    );
    await waitFor(() => {
      expect(wrapper.style.height).toBe("420px");
      expect(
        container.querySelector(".ag-paging-panel:not(.ag-hidden)"),
      ).not.toBeNull();
    });

    rerender(
      <DataGrid
        columnNames={["name"]}
        data={fiftyOneRows}
        fitDashboardRows={true}
        pagination={false}
      />,
    );
    await waitFor(() => {
      expect(
        container.querySelector(".ag-paging-panel:not(.ag-hidden)"),
      ).toBeNull();
    });
  });
});
