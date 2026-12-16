import { AvandarProvider } from "@avandar/plugin-sdk";
import { MantineProvider } from "@mantine/core";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CaseEpicurveModal } from "../CaseEpicurveModal";
import {
  buildCaseEpicurveApi,
  CASE_ROWS,
  getChartWidth,
  getLegendTexts,
  getTickTexts,
  makeSlotResult,
  SLOT_HANDLE,
} from "./CaseEpicurveModal.fixtures";
import type { CaseEpicurveModalApiOptions } from "./CaseEpicurveModal.fixtures";
import type { AvandarApi } from "@avandar/plugin-sdk";

type ResizeCallback = (
  entries: Array<{ contentRect: { width: number } }>,
) => void;

function _renderModal(
  options: Pick<
    CaseEpicurveModalApiOptions,
    "querySlot" | "rows" | "openDataSlotBinding"
  > = {},
): { api: AvandarApi } {
  const rows = options.rows ?? CASE_ROWS;
  const api = buildCaseEpicurveApi({
    ...options,
    fetchRows: vi.fn(() => {
      return Promise.resolve({ rows, isTruncated: false });
    }),
    defaultQuerySlot: vi.fn(() => {
      return Promise.resolve(makeSlotResult());
    }),
    defaultOpenDataSlotBinding: vi.fn(() => {
      return Promise.resolve();
    }),
  });
  render(
    <MantineProvider>
      <AvandarProvider api={api}>
        <CaseEpicurveModal />
      </AvandarProvider>
    </MantineProvider>,
  );
  return { api };
}

function _getTableCells(table: HTMLElement): string[][] {
  return within(table)
    .getAllByRole("row")
    .map((row) => {
      return Array.from(row.querySelectorAll("th, td")).map((cell) => {
        return cell.textContent ?? "";
      });
    });
}

function _stubResizeObserver(): (width: number) => void {
  const callbacks: ResizeCallback[] = [];
  const fakeObserver = vi.fn(function (callback: ResizeCallback) {
    callbacks.push(callback);
    return {
      observe: vi.fn(),
      unobserve: vi.fn(),
      disconnect: vi.fn(),
    };
  });
  vi.stubGlobal("ResizeObserver", fakeObserver);
  return (width) => {
    act(() => {
      callbacks.forEach((callback) => {
        callback([{ contentRect: { width } }]);
      });
    });
  };
}

describe("CaseEpicurveModal (chart, controls, and table)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("draws the chart as wide as the space it is given", async () => {
    const setContainerWidth = _stubResizeObserver();
    _renderModal();
    await screen.findByRole("img", { name: "Case epicurve" });

    setContainerWidth(430);

    await waitFor(() => {
      expect(getChartWidth()).toBe(430);
    });
  });

  it("never draws the chart narrower than a readable minimum or wider than the modal", async () => {
    const setContainerWidth = _stubResizeObserver();
    _renderModal();
    await screen.findByRole("img", { name: "Case epicurve" });

    setContainerWidth(40);
    await waitFor(() => {
      expect(getChartWidth()).toBe(280);
    });

    setContainerWidth(5000);
    await waitFor(() => {
      expect(getChartWidth()).toBe(720);
    });
  });

  it("says it is reading the case records until they arrive", () => {
    _renderModal({
      querySlot: () => {
        return new Promise(() => {});
      },
    });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Reading the case records…",
    );
  });

  it("draws the epicurve of the bound cases", async () => {
    _renderModal();

    expect(
      await screen.findByRole("img", { name: "Case epicurve" }),
    ).toBeInTheDocument();
  });

  it("reads the onset date and district of every case the slot holds", async () => {
    const { api } = _renderModal();

    await screen.findByRole("img", { name: "Case epicurve" });

    expect(api.data.querySlot).toHaveBeenCalledWith("cases");
    expect(api.data.fetchRows).toHaveBeenCalledWith(SLOT_HANDLE, {
      columns: ["onsetDate", "district"],
      limit: CASE_ROWS.length,
    });
  });

  it("buckets the cases by epi week until another interval is picked", async () => {
    _renderModal();
    await screen.findByRole("img", { name: "Case epicurve" });

    expect(getTickTexts()).toEqual(["2026-01-04"]);
  });

  it("buckets the cases by day when Day is picked", async () => {
    _renderModal();
    await screen.findByRole("img", { name: "Case epicurve" });

    fireEvent.click(screen.getByRole("radio", { name: "Day" }));

    await waitFor(() => {
      expect(getTickTexts()).toEqual([
        "2026-01-05",
        "2026-01-06",
        "2026-01-07",
      ]);
    });
  });

  it("stacks the bars by district when Stack by district is on", async () => {
    _renderModal();
    await screen.findByRole("img", { name: "Case epicurve" });

    fireEvent.click(screen.getByRole("switch", { name: "Stack by district" }));

    await waitFor(() => {
      expect(getLegendTexts()).toEqual(["Ilala", "Kinondoni"]);
    });
  });

  it("disables Stack by district with a reason when no case has a district", async () => {
    _renderModal({
      rows: [
        { onsetDate: "2026-01-05", district: null },
        { onsetDate: "2026-01-07", district: null },
      ],
    });
    await screen.findByRole("img", { name: "Case epicurve" });

    const stackSwitch = screen.getByRole("switch", {
      name: "Stack by district",
    });

    expect(stackSwitch).toBeDisabled();
    expect(stackSwitch).toHaveAccessibleDescription(
      "None of these cases has a district.",
    );
  });

  it("warns above the chart that only some of the cases are counted when the slot holds more", async () => {
    _renderModal({
      querySlot: () => {
        return Promise.resolve(makeSlotResult({ isTruncated: true }));
      },
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The slot holds more than 3 cases. Only 3, not necessarily the earliest, are counted.",
    );
  });

  it("shows no truncation warning when the slot holds every case", async () => {
    _renderModal();
    await screen.findByRole("img", { name: "Case epicurve" });

    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("lists the counts of the chart in a table opened by Show as table", async () => {
    _renderModal();
    await screen.findByRole("img", { name: "Case epicurve" });

    expect(screen.queryByRole("table")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Day" }));
    const showButton = screen.getByRole("button", { name: "Show as table" });
    expect(showButton).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(showButton);

    const table = await screen.findByRole("table", {
      name: "Cases in each period of the case epicurve",
    });
    expect(screen.getByRole("button", { name: "Hide table" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(_getTableCells(table)).toEqual([
      ["Period starting", "Cases"],
      ["2026-01-05", "1"],
      ["2026-01-06", "0"],
      ["2026-01-07", "2"],
    ]);
  });

  it("gives the table a column for each district when stacked by district", async () => {
    _renderModal();
    await screen.findByRole("img", { name: "Case epicurve" });

    fireEvent.click(screen.getByRole("switch", { name: "Stack by district" }));
    fireEvent.click(screen.getByRole("button", { name: "Show as table" }));

    expect(_getTableCells(await screen.findByRole("table"))).toEqual([
      ["Period starting", "Ilala", "Kinondoni"],
      ["2026-01-04", "2", "1"],
    ]);
  });
});
