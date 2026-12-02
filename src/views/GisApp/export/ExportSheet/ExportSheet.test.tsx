import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { ExportSheet } from "@/views/GisApp/export/ExportSheet/ExportSheet";
import {
  createAggregateOnlyLayer,
  createBaseExportConfig,
  createExportSheetProps,
  renderExportSheet,
} from "./ExportSheet.testFixtures";
import type { ExportSheetConfigUpdate } from "./ExportSheet.testFixtures";

const { useExportPdfDownloadMock } = vi.hoisted(() => {
  return { useExportPdfDownloadMock: vi.fn() };
});

vi.mock(
  "@/views/GisApp/export/useExportPdfDownload/useExportPdfDownload",
  () => {
    return { useExportPdfDownload: useExportPdfDownloadMock };
  },
);

describe("ExportSheet", () => {
  beforeEach(() => {
    useExportPdfDownloadMock.mockReset();
    useExportPdfDownloadMock.mockReturnValue({
      status: "idle",
      errorMessage: undefined,
      download: vi.fn(),
    });
  });

  it("persists the paper size", () => {
    const onConfigChange = vi.fn<(update: ExportSheetConfigUpdate) => void>();
    renderExportSheet({ onConfigChange });

    fireEvent.click(screen.getByRole("radio", { name: "US Letter" }));

    expect(
      onConfigChange.mock.calls[0]![0](createBaseExportConfig()).exportLayout
        .paper,
    ).toBe("letter");
  });

  it("persists the orientation", () => {
    const onConfigChange = vi.fn<(update: ExportSheetConfigUpdate) => void>();
    renderExportSheet({ onConfigChange });

    fireEvent.click(screen.getByRole("radio", { name: "Portrait" }));

    expect(
      onConfigChange.mock.calls[0]![0](createBaseExportConfig()).exportLayout
        .orientation,
    ).toBe("portrait");
  });

  it("persists an edited title", () => {
    const onConfigChange = vi.fn<(update: ExportSheetConfigUpdate) => void>();
    renderExportSheet({ onConfigChange });

    fireEvent.change(screen.getByRole("textbox", { name: "Title" }), {
      target: { value: "North Kivu" },
    });

    expect(
      onConfigChange.mock.calls.at(-1)![0](createBaseExportConfig())
        .exportLayout.title.text,
    ).toBe("North Kivu");
  });

  it("shows the live title fallback as a placeholder", () => {
    renderExportSheet({ mapName: "Cholera response" });

    const titleInput = screen.getByRole("textbox", { name: "Title" });
    expect(titleInput).toHaveAttribute("placeholder", "Cholera response");
    expect(titleInput).toHaveValue("");
  });

  it("shows the live source-line fallback as a placeholder", () => {
    renderExportSheet({});

    const sourceLineInput = screen.getByRole("textbox", {
      name: "Source line",
    });
    expect(sourceLineInput).toHaveAttribute(
      "placeholder",
      "MapLibre, OpenStreetMap contributors",
    );
    expect(sourceLineInput).toHaveValue("");
  });

  it("unsets the disclaimer when the field is cleared", () => {
    const onConfigChange = vi.fn<(update: ExportSheetConfigUpdate) => void>();
    renderExportSheet({ onConfigChange, disclaimer: "Our own wording." });

    fireEvent.change(screen.getByRole("textbox", { name: "Disclaimer" }), {
      target: { value: "" },
    });

    expect(
      onConfigChange.mock.calls.at(-1)![0](createBaseExportConfig())
        .exportLayout.disclaimer,
    ).toBeUndefined();
  });

  it("keeps the mandatory controls checked, disabled, and focusable", () => {
    renderExportSheet({});

    ["Source attribution", "Boundary disclaimer", "Production date"].forEach(
      (name) => {
        const control = screen.getByRole("checkbox", {
          name: new RegExp(name),
        });
        expect(control).toBeChecked();
        expect(control).toHaveAttribute("aria-disabled", "true");
        expect(control).not.toBeDisabled();
        expect(control).toHaveAccessibleName(/Always included/);
      },
    );
  });

  it("does not let a mandatory control be unchecked", () => {
    const onConfigChange = vi.fn<(update: ExportSheetConfigUpdate) => void>();
    renderExportSheet({ onConfigChange });

    fireEvent.click(
      screen.getByRole("checkbox", { name: /Boundary disclaimer/ }),
    );

    expect(onConfigChange).not.toHaveBeenCalled();
  });

  it("shows the filter readout only when a filter is set", () => {
    const { rerender } = renderExportSheet({});
    expect(screen.queryByText("Area of interest applied")).toBeNull();

    rerender(
      <ExportSheet
        {...createExportSheetProps({})}
        config={{
          ...createBaseExportConfig(),
          aoi: {
            type: "Polygon",
            coordinates: [
              [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 0],
              ],
            ],
          },
        }}
      />,
    );
    expect(screen.getByText("Area of interest applied")).toBeInTheDocument();
  });

  it("states the aggregate-only suppression when such a layer is visible", () => {
    renderExportSheet({ layers: [createAggregateOnlyLayer()] });

    expect(
      screen.getByText(/applies the same suppression as the screen/),
    ).toBeInTheDocument();
  });

  it("warns about a dark basemap without disabling download", () => {
    renderExportSheet({ basemap: { type: "builtIn", style: "dark" } });

    expect(screen.getByText(/photocopy poorly/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
  });

  it("stays available with an empty layer stack", () => {
    renderExportSheet({ layers: [] });

    expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
  });

  it("stays available while DuckDB Spatial is unavailable", () => {
    // ExportSheet snapshots whatever the screen already shows and has no
    // notion of spatial availability, so nothing here can gate download.
    renderExportSheet({});

    expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
  });

  it("disables the download while the export is pending", () => {
    useExportPdfDownloadMock.mockReturnValue({
      status: "pending",
      errorMessage: undefined,
      download: vi.fn(),
    });

    renderExportSheet({});

    expect(screen.getByRole("button", { name: "Download PDF" })).toBeDisabled();
  });

  it("shows a retry status when the download fails", () => {
    useExportPdfDownloadMock.mockReturnValue({
      status: "error",
      errorMessage: "The PDF could not be created: boom",
      download: vi.fn(),
    });

    renderExportSheet({});

    expect(
      screen.getByText("The PDF could not be created: boom"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download PDF" })).toBeEnabled();
  });

  it("gives the preview an accessible name", () => {
    renderExportSheet({});

    expect(
      screen.getByRole("img", { name: "Export preview" }),
    ).toBeInTheDocument();
  });

  it("offers to add the map to a dashboard from its footer", () => {
    const onAddToDashboard = vi.fn();
    render(
      <ExportSheet
        {...createExportSheetProps({})}
        onAddToDashboard={onAddToDashboard}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Add to dashboard" }));

    expect(onAddToDashboard).toHaveBeenCalledOnce();
  });
});
