import { uuid } from "$/lib/uuid";
import { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import { render } from "@/test-utils";
import { ExportSheet } from "@/views/GisApp/export/ExportSheet/ExportSheet";
import type { QueryColumn } from "$/models/queries/QueryColumn/QueryColumn";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { RenderResult } from "@testing-library/react";
import type { ComponentProps } from "react";

/** Config updater callback passed to `ExportSheet.onConfigChange`. */
export type ExportSheetConfigUpdate = (
  config: AvaMapConfig.T,
) => AvaMapConfig.T;

/** Props accepted by the `ExportSheet` component. */
export type ExportSheetProps = ComponentProps<typeof ExportSheet>;

/** Partial fixture overrides supported by `createExportSheetProps`. */
export type ExportSheetOverrides = Partial<{
  onConfigChange: (update: ExportSheetConfigUpdate) => void;
  mapName: string;
  disclaimer: string;
  layers: MapLayer.T[];
  basemap: AvaMapConfig.Basemap;
}>;

/** A bare config with one visible standard layer so a subtitle can resolve. */
export function createBaseExportConfig(): AvaMapConfig.T {
  const layer = {
    ...MapLayer.createArea("Attack rate"),
    legend: {
      ...MapLayer.createArea("Attack rate").legend,
      title: "Attack rate by health zone",
    },
  };
  return AvaMapConfig.withLayerAdded({
    config: AvaMapConfig.makeEmpty(),
    layer,
  });
}

/** Creates an area layer configured with aggregate-only sensitivity. */
export function createAggregateOnlyLayer(): MapLayer.T {
  return MapLayer.withSensitivity(MapLayer.createArea("GBV service points"), {
    mode: "aggregateOnly",
    minCellCount: 5,
    minGeoLevel: "district",
  });
}

/** An exact point layer, which a feature list can print. */
export function createExportPointLayer(
  queryColumns: MapLayer.T["source"]["queryColumns"] = [],
): MapLayer.T {
  const layer = MapLayer.makeEmpty("Sites");
  return {
    ...layer,
    source: { ...layer.source, queryColumns },
    geoBinding: {
      type: "latLngColumns",
      latitude: uuid<QueryColumn.Id>(),
      longitude: uuid<QueryColumn.Id>(),
    },
  };
}

/** A map holding `layer`, with an optional export feature list. */
export function createConfigWithLayer(
  options: Readonly<{
    layer: MapLayer.T;
    featureList?: AvaMapConfig.ExportFeatureList;
  }>,
): AvaMapConfig.T {
  const base = AvaMapConfig.makeEmpty();
  return {
    ...base,
    layers: [options.layer],
    exportLayout: { ...base.exportLayout, featureList: options.featureList },
  };
}

function _buildExportConfig(overrides: ExportSheetOverrides): AvaMapConfig.T {
  let config = createBaseExportConfig();
  if (overrides.layers !== undefined) {
    config = { ...config, layers: overrides.layers };
  }
  if (overrides.basemap !== undefined) {
    config = { ...config, basemap: overrides.basemap };
  }
  if (overrides.disclaimer !== undefined) {
    config = {
      ...config,
      exportLayout: {
        ...config.exportLayout,
        disclaimer: overrides.disclaimer,
      },
    };
  }
  return config;
}

/** Builds default `ExportSheet` props merged with test overrides. */
export function createExportSheetProps(
  overrides: ExportSheetOverrides,
): ExportSheetProps {
  return {
    opened: true,
    onClose: () => {
      return;
    },
    config: _buildExportConfig(overrides),
    mapName: overrides.mapName ?? "Cholera response",
    workspaceName: "Test workspace",
    workspaceId: uuid<Workspace.Id>(),
    basemapAttribution: "MapLibre, OpenStreetMap contributors",
    spec: { sources: {}, layers: [] },
    view: { center: [0, 0], zoom: 4 },
    legendEntries: [],
    hasDrawnDisputedFeature: false,
    onAddToDashboard: () => {
      return;
    },
    onConfigChange:
      overrides.onConfigChange ??
      (() => {
        return;
      }),
  };
}

/** Renders `ExportSheet` with merged test prop overrides. */
export function renderExportSheet(
  overrides: ExportSheetOverrides,
): RenderResult {
  return render(<ExportSheet {...createExportSheetProps(overrides)} />);
}
