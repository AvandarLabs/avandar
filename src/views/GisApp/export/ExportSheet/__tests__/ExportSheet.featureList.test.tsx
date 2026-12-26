import { beforeEach, describe, expect, it, vi } from "vitest";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { createDatasetQueryColumn } from "$/models/queries/QueryColumn/QueryColumn.fixtures";
import { fireEvent, render, screen } from "@/test-utils";
import { ExportSheet } from "@/views/GisApp/export/ExportSheet/ExportSheet";
import {
  createAggregateOnlyLayer,
  createConfigWithLayer,
  createExportPointLayer,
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

describe("ExportSheet feature list", () => {
  beforeEach(() => {
    useExportPdfDownloadMock.mockReset();
    useExportPdfDownloadMock.mockReturnValue({
      status: "idle",
      errorMessage: undefined,
      download: vi.fn(),
    });
  });

  it("includes a feature list of the first listable layer, capped at 200 rows", () => {
    const onConfigChange = vi.fn<(update: ExportSheetConfigUpdate) => void>();
    const config = createConfigWithLayer({ layer: createExportPointLayer() });
    render(
      <ExportSheet
        {...createExportSheetProps({ onConfigChange })}
        config={config}
      />,
    );

    fireEvent.click(
      screen.getByRole("switch", { name: "Include a feature list" }),
    );

    expect(
      onConfigChange.mock.calls.at(-1)![0](config).exportLayout.featureList,
    ).toEqual({
      layerId: config.layers[0]!.id,
      columnIds: [],
      sort: undefined,
      maxRows: 200,
    });
  });

  it("removes the feature list when the switch is turned off", () => {
    const onConfigChange = vi.fn<(update: ExportSheetConfigUpdate) => void>();
    const layer = createExportPointLayer();
    const config = createConfigWithLayer({
      layer,
      featureList: {
        layerId: layer.id,
        columnIds: [],
        sort: undefined,
        maxRows: 200,
      },
    });
    render(
      <ExportSheet
        {...createExportSheetProps({ onConfigChange })}
        config={config}
      />,
    );

    fireEvent.click(
      screen.getByRole("switch", { name: "Include a feature list" }),
    );

    expect(
      onConfigChange.mock.calls.at(-1)![0](config).exportLayout.featureList,
    ).toBeUndefined();
  });

  it.each([
    { label: "an aggregate-only layer", layers: [createAggregateOnlyLayer()] },
    { label: "an unbound area layer", layers: [MapLayer.createArea("Zones")] },
  ])("disables the feature list when the map has only $label", ({ layers }) => {
    renderExportSheet({ layers });

    const featureListSwitch = screen.getByRole("switch", {
      name: "Include a feature list",
    });
    expect(featureListSwitch).toBeDisabled();
    expect(featureListSwitch).toHaveAccessibleDescription(
      "Only point, line, or polygon layers with exact locations can be listed.",
    );
  });

  it("adds a checked column to the feature list in the layer's column order", () => {
    const onConfigChange = vi.fn<(update: ExportSheetConfigUpdate) => void>();
    const siteId = createDatasetQueryColumn({
      name: "site_id",
      dataType: "varchar",
    });
    const cases = createDatasetQueryColumn({
      name: "cases",
      dataType: "bigint",
    });
    const layer = createExportPointLayer([siteId, cases]);
    const config = createConfigWithLayer({
      layer,
      featureList: {
        layerId: layer.id,
        columnIds: [cases.id],
        sort: undefined,
        maxRows: 200,
      },
    });
    render(
      <ExportSheet
        {...createExportSheetProps({ onConfigChange })}
        config={config}
      />,
    );

    fireEvent.click(screen.getByRole("checkbox", { name: "site_id" }));

    expect(
      onConfigChange.mock.calls.at(-1)![0](config).exportLayout.featureList
        ?.columnIds,
    ).toEqual([siteId.id, cases.id]);
  });

  it("never offers a layer's latitude or longitude column", () => {
    const name = createDatasetQueryColumn({
      name: "site_name",
      dataType: "varchar",
    });
    const latitude = createDatasetQueryColumn({
      name: "latitude",
      dataType: "double",
    });
    const longitude = createDatasetQueryColumn({
      name: "longitude",
      dataType: "double",
    });
    const emptyLayer = MapLayer.makeEmpty("Sites");
    const layer: MapLayer.T = {
      ...emptyLayer,
      source: {
        ...emptyLayer.source,
        queryColumns: [name, latitude, longitude],
      },
      geoBinding: {
        type: "latLngColumns",
        latitude: latitude.id,
        longitude: longitude.id,
      },
    };
    const config = createConfigWithLayer({
      layer,
      featureList: {
        layerId: layer.id,
        columnIds: [name.id],
        sort: undefined,
        maxRows: 200,
      },
    });
    render(<ExportSheet {...createExportSheetProps({})} config={config} />);

    expect(
      screen.getByRole("checkbox", { name: "site_name" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "latitude" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "longitude" }),
    ).not.toBeInTheDocument();
  });

  it("offers and saves the source columns a popup-all layer's PDF prints", () => {
    const onConfigChange = vi.fn<(update: ExportSheetConfigUpdate) => void>();
    const [geometry, schoolName, address] = [
      "the_geom",
      "school_name",
      "address",
    ].map((name) => {
      return createDatasetQueryColumn({ name, dataType: "varchar" });
    });
    const emptyLayer = MapLayer.makeEmpty("Schools");
    const layer: MapLayer.T = {
      ...emptyLayer,
      source: {
        ...emptyLayer.source,
        queryColumns: [geometry!],
        sourceColumns: [geometry!, schoolName!, address!],
      },
      geoBinding: {
        type: "geometryColumn",
        column: geometry!.id,
        encoding: "wkt",
        family: "point",
        simplification: undefined,
        sourceCrs: undefined,
      },
      popup: { columnIds: "all", action: undefined },
    };
    const config = createConfigWithLayer({ layer });
    render(
      <ExportSheet
        {...createExportSheetProps({ onConfigChange })}
        config={config}
      />,
    );

    fireEvent.click(
      screen.getByRole("switch", { name: "Include a feature list" }),
    );

    expect(
      onConfigChange.mock.calls.at(-1)![0](config).exportLayout.featureList
        ?.columnIds,
    ).toEqual([schoolName!.id, address!.id]);
  });

  it("persists the feature list's maximum rows", () => {
    const onConfigChange = vi.fn<(update: ExportSheetConfigUpdate) => void>();
    const layer = createExportPointLayer();
    const config = createConfigWithLayer({
      layer,
      featureList: {
        layerId: layer.id,
        columnIds: [],
        sort: undefined,
        maxRows: 200,
      },
    });
    render(
      <ExportSheet
        {...createExportSheetProps({ onConfigChange })}
        config={config}
      />,
    );

    fireEvent.change(screen.getByRole("textbox", { name: "Maximum rows" }), {
      target: { value: "50" },
    });

    expect(
      onConfigChange.mock.calls.at(-1)![0](config).exportLayout.featureList
        ?.maxRows,
    ).toBe(50);
  });
});
