import { AvandarProvider, PluginError } from "@avandar/plugin-sdk";
import { MantineProvider } from "@mantine/core";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CaseEpicurveModal } from "../CaseEpicurveModal";
import {
  buildCaseEpicurveApi,
  CASE_ROWS,
  getLegendTexts,
  makeDailyRows,
  makeRejectedQuerySlot,
  makeSlotResult,
} from "./CaseEpicurveModal.fixtures";
import type { CaseEpicurveModalApiOptions } from "./CaseEpicurveModal.fixtures";
import type { AvandarApi } from "@avandar/plugin-sdk";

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

describe("CaseEpicurveModal (edge cases and slot errors)", () => {
  it("says there is nothing to chart when no case has an onset date", async () => {
    _renderModal({
      rows: [{ onsetDate: null, district: "Ilala" }],
    });

    expect(
      await screen.findByText(
        "None of these cases has an onset date to chart.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Case epicurve" })).toBeNull();
  });

  it("says how many earlier cases are not charted when the interval holds more buckets than the curve keeps", async () => {
    const rows = makeDailyRows(250);
    _renderModal({
      rows,
      querySlot: () => {
        return Promise.resolve(makeSlotResult({ rowCount: rows.length }));
      },
    });
    await screen.findByRole("img", { name: "Case epicurve" });

    expect(screen.queryByText(/earlier cases are not charted/)).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Day" }));

    expect(
      await screen.findByText(
        "Showing the latest 200 days. 50 earlier cases are not charted.",
      ),
    ).toBeInTheDocument();
  });

  it("says how many cases have no onset date and are not charted", async () => {
    _renderModal({
      rows: [
        { onsetDate: "2026-01-05", district: "Ilala" },
        { onsetDate: null, district: "Ilala" },
        { onsetDate: "not a date", district: "Ilala" },
      ],
    });

    expect(
      await screen.findByText(
        "2 cases have no onset date and are not charted.",
      ),
    ).toBeInTheDocument();
  });

  it("uses the singular when one case has no onset date", async () => {
    _renderModal({
      rows: [
        { onsetDate: "2026-01-05", district: "Ilala" },
        { onsetDate: null, district: "Ilala" },
      ],
    });

    expect(
      await screen.findByText("1 case has no onset date and is not charted."),
    ).toBeInTheDocument();
  });

  it("notes no uncharted cases when every case is on the chart", async () => {
    _renderModal();
    await screen.findByRole("img", { name: "Case epicurve" });

    expect(screen.queryByText(/not charted/)).toBeNull();
  });

  it("treats padded districts as one district and a blank one as none", async () => {
    _renderModal({
      rows: [
        { onsetDate: "2026-01-05", district: "Ilala " },
        { onsetDate: "2026-01-05", district: " Ilala" },
        { onsetDate: "2026-01-05", district: "   " },
      ],
    });
    await screen.findByRole("img", { name: "Case epicurve" });

    fireEvent.click(screen.getByRole("switch", { name: "Stack by district" }));

    await waitFor(() => {
      expect(getLegendTexts()).toEqual(["Ilala", "Unknown"]);
    });
  });

  it("disables Stack by district when every district is blank", async () => {
    _renderModal({
      rows: [
        { onsetDate: "2026-01-05", district: "  " },
        { onsetDate: "2026-01-07", district: "" },
      ],
    });
    await screen.findByRole("img", { name: "Case epicurve" });

    expect(
      screen.getByRole("switch", { name: "Stack by district" }),
    ).toBeDisabled();
  });

  it("says there are no case records yet when the slot holds none", async () => {
    _renderModal({
      rows: [],
      querySlot: () => {
        return Promise.resolve(makeSlotResult({ rowCount: 0 }));
      },
    });

    expect(await screen.findByText("No case records yet.")).toBeInTheDocument();
    expect(
      screen.queryByText("None of these cases has an onset date to chart."),
    ).toBeNull();
    expect(
      screen.queryByText("None of these cases has a district."),
    ).toBeNull();
  });

  it("asks to choose the case records when none are chosen", async () => {
    _renderModal({ querySlot: makeRejectedQuerySlot("SlotNotBound") });

    const alert = await screen.findByRole("alert");

    expect(alert).toHaveTextContent(
      "No case records are chosen for this plugin yet.",
    );
    expect(
      within(alert).getByRole("button", { name: "Choose records" }),
    ).toBeInTheDocument();
  });

  it("asks to choose the case records again when the chosen ones no longer fit", async () => {
    _renderModal({ querySlot: makeRejectedQuerySlot("SlotBroken") });

    const alert = await screen.findByRole("alert");

    expect(alert).toHaveTextContent(
      "The case records chosen for this plugin have changed",
    );
    expect(
      within(alert).getByRole("button", { name: "Choose records" }),
    ).toBeInTheDocument();
  });

  it("opens the cases binding and reads the cases again once it closes", async () => {
    const querySlot = vi
      .fn<NonNullable<AvandarApi["data"]["querySlot"]>>()
      .mockRejectedValueOnce(new PluginError("SlotNotBound", "Not bound."))
      .mockResolvedValue(makeSlotResult());
    const openDataSlotBinding = vi.fn(() => {
      return Promise.resolve();
    });
    _renderModal({ querySlot, openDataSlotBinding });

    fireEvent.click(
      await screen.findByRole("button", { name: "Choose records" }),
    );

    expect(
      await screen.findByRole("img", { name: "Case epicurve" }),
    ).toBeInTheDocument();
    expect(openDataSlotBinding).toHaveBeenCalledWith("cases");
  });

  it("offers no Choose records button when the host cannot open the binding", async () => {
    _renderModal({
      querySlot: makeRejectedQuerySlot("SlotNotBound"),
      openDataSlotBinding: null,
    });

    await screen.findByRole("alert");

    expect(screen.queryByRole("button", { name: "Choose records" })).toBeNull();
  });

  it("shows the reason when the case records cannot be read", async () => {
    _renderModal({ querySlot: makeRejectedQuerySlot("PermissionDenied") });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Could not read the case records: The slot failed: PermissionDenied.",
    );
  });

  it("explains that case records cannot be read when the host offers no querySlot", async () => {
    _renderModal({ querySlot: null });

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This version of Avandar cannot read case records for plugins.",
    );
  });
});
