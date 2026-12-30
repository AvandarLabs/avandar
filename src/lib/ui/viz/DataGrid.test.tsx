import { screen, waitFor } from "@testing-library/react";
import { AllCommunityModule, ModuleRegistry } from "ag-grid-community";
import { describe, expect, it, vi } from "vitest";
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

  it("resizes across live filter 51->1->0->51, clamps stale page on shrink, and tracks delayed scrollbar", async () => {
    const fiftyOneRows = Array.from({ length: 51 }, (_v, idx) => {
      return { name: `Row ${idx + 1}` };
    });
    let gridApi: GridApi | undefined;
    const { container, rerender, unmount } = render(
      <DataGrid
        columnNames={["name"]}
        data={fiftyOneRows}
        fitDashboardRows={true}
        onGridReady={(event) => {
          gridApi = event.api;
        }}
      />,
    );
    const wrapper = container.querySelector(
      '[style*="display: flex"]',
    ) as HTMLElement;
    await waitFor(() => {
      expect(gridApi).toBeDefined();
      expect(wrapper.style.height).toBe("420px");
    });

    // Navigate to page 2 (1 row: Row 51) -> height shrinks below 420px.
    gridApi!.paginationGoToNextPage();
    await waitFor(() => {
      expect(gridApi!.paginationGetCurrentPage()).toBe(1);
      expect(Number.parseInt(wrapper.style.height, 10)).toBeLessThan(200);
    });

    // Filter down to 1 row -> pager hides and stays compact.
    gridApi!.setFilterModel({
      name: { filterType: "text", type: "equals", filter: "Row 1" },
    });
    await waitFor(() => {
      expect(gridApi!.getDisplayedRowCount()).toBe(1);
      expect(
        container.querySelector(".ag-paging-panel:not(.ag-hidden)"),
      ).toBeNull();
      expect(Number.parseInt(wrapper.style.height, 10)).toBeLessThan(200);
    });

    // Filter down to 0 rows -> empty height, no pager.
    gridApi!.setFilterModel({
      name: { filterType: "text", type: "equals", filter: "NoSuchRow" },
    });
    await waitFor(() => {
      expect(gridApi!.getDisplayedRowCount()).toBe(0);
      expect(Number.parseInt(wrapper.style.height, 10)).toBeGreaterThanOrEqual(
        120,
      );
      expect(Number.parseInt(wrapper.style.height, 10)).toBeLessThan(240);
    });

    // Clear filter back to 51 rows -> 420px and pager returns.
    gridApi!.setFilterModel(null);
    await waitFor(() => {
      expect(gridApi!.getDisplayedRowCount()).toBe(51);
      expect(wrapper.style.height).toBe("420px");
      expect(
        container.querySelector(".ag-paging-panel:not(.ag-hidden)"),
      ).not.toBeNull();
    });

    // Shrink from page 2 across threshold (51 -> 1 row): clamps page to 0.
    gridApi!.paginationGoToPage(1);
    rerender(
      <DataGrid
        columnNames={["name"]}
        data={[{ name: "Only row" }]}
        fitDashboardRows={true}
      />,
    );
    await waitFor(() => {
      expect(gridApi!.paginationGetCurrentPage()).toBe(0);
      expect(Number.parseInt(wrapper.style.height, 10)).toBeLessThan(200);
    });

    // Delayed horizontal scrollbar at fixed outer width grows grid height.
    const beforeScroll = Number.parseInt(wrapper.style.height, 10);
    const horizontalScrollbar = container.querySelector<HTMLElement>(
      ".ag-body-horizontal-scroll",
    );
    expect(horizontalScrollbar).not.toBeNull();
    Object.defineProperty(horizontalScrollbar!, "offsetHeight", {
      configurable: true,
      value: 16,
    });
    horizontalScrollbar!.classList.remove("ag-hidden");
    await waitFor(() => {
      const after = Number.parseInt(wrapper.style.height, 10);
      expect(after).toBeGreaterThanOrEqual(beforeScroll + 16);
    });

    unmount();
  });

  it("keeps observers stable across row updates, disconnects active instances on unmount, and ignores late callbacks after GridApi destruction", async () => {
    type ObservedEntry<TCb> = {
      callback: TCb;
      disconnect: ReturnType<typeof vi.fn>;
      targets: Node[];
    };
    const resizeEntries: Array<ObservedEntry<ResizeObserverCallback>> = [];
    const mutationEntries: Array<ObservedEntry<MutationCallback>> = [];
    const OriginalResizeObserver = globalThis.ResizeObserver;
    const OriginalMutationObserver = globalThis.MutationObserver;

    const TrackingResizeObserver = vi.fn(function (
      callback: ResizeObserverCallback,
    ) {
      const instance = new OriginalResizeObserver(callback);
      const originalDisconnect = instance.disconnect.bind(instance);
      const disconnect = vi.fn(() => {
        originalDisconnect();
      });
      instance.disconnect = disconnect;
      const targets: Node[] = [];
      const originalObserve = instance.observe.bind(instance);
      instance.observe = (target) => {
        targets.push(target);
        originalObserve(target);
      };
      resizeEntries.push({ callback, disconnect, targets });
      return instance;
    });
    const TrackingMutationObserver = vi.fn(function (
      callback: MutationCallback,
    ) {
      const instance = new OriginalMutationObserver(callback);
      const originalDisconnect = instance.disconnect.bind(instance);
      const disconnect = vi.fn(() => {
        originalDisconnect();
      });
      instance.disconnect = disconnect;
      const targets: Node[] = [];
      const originalObserve = instance.observe.bind(instance);
      instance.observe = (target, options) => {
        targets.push(target);
        originalObserve(target, options);
      };
      mutationEntries.push({ callback, disconnect, targets });
      return instance;
    });

    vi.stubGlobal("ResizeObserver", TrackingResizeObserver);
    vi.stubGlobal("MutationObserver", TrackingMutationObserver);
    try {
      let gridApi: GridApi | undefined;
      const { container, rerender, unmount } = render(
        <DataGrid
          columnNames={["name"]}
          data={[{ name: "Row 1" }]}
          fitDashboardRows={true}
          onGridReady={(event) => {
            gridApi = event.api;
          }}
        />,
      );
      await waitFor(() => {
        expect(gridApi).toBeDefined();
      });

      const activeResize = resizeEntries.filter((entry) => {
        return entry.disconnect.mock.calls.length === 0;
      });
      const activeMutation = mutationEntries.filter((entry) => {
        return entry.disconnect.mock.calls.length === 0;
      });
      expect(activeResize.length).toBeGreaterThan(0);
      expect(activeMutation.length).toBeGreaterThan(0);
      const scrollbar = container.querySelector(".ag-body-horizontal-scroll");
      expect(scrollbar).not.toBeNull();
      const scrollbarObserver = mutationEntries.find((entry) => {
        return entry.targets.some((target) => {
          return target === scrollbar || scrollbar!.contains(target);
        });
      });
      expect(scrollbarObserver).toBeDefined();
      const scrollbarDisconnects =
        scrollbarObserver!.disconnect.mock.calls.length;
      const resizeCountBeforeRerender = resizeEntries.length;

      // Row count change must not tear down and recreate ResizeObserver.
      rerender(
        <DataGrid
          columnNames={["name"]}
          data={[{ name: "Row 1" }, { name: "Row 2" }, { name: "Row 3" }]}
          fitDashboardRows={true}
        />,
      );
      expect(resizeEntries.length).toBe(resizeCountBeforeRerender);
      activeResize.forEach((entry) => {
        expect(entry.disconnect).not.toHaveBeenCalled();
      });

      const rowCountSpy = vi.spyOn(gridApi!, "getDisplayedRowCount");

      // Unmount disconnects active observers and destroys GridApi.
      unmount();
      activeResize.forEach((entry) => {
        expect(entry.disconnect).toHaveBeenCalledTimes(1);
      });
      activeMutation.forEach((entry) => {
        expect(entry.disconnect).toHaveBeenCalledTimes(1);
      });
      expect(scrollbarObserver!.disconnect).toHaveBeenCalledTimes(
        scrollbarDisconnects + 1,
      );
      expect(gridApi!.isDestroyed()).toBe(true);

      // Late observer callbacks firing after teardown must be ignored cleanly.
      rowCountSpy.mockClear();
      expect(() => {
        activeResize.forEach((entry) => {
          entry.callback([], {} as ResizeObserver);
        });
        activeMutation.forEach((entry) => {
          entry.callback([], {} as MutationObserver);
        });
        scrollbarObserver!.callback([], {} as MutationObserver);
      }).not.toThrow();
      expect(rowCountSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
