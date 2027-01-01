/** Clinic layers and legend edits for `locatedLayerLegends` tests. */
import { expect } from "vitest";
import { createTextQueryColumn } from "@/clients/maps/MapSnapshot/compileMapSnapshot/compileMapSnapshot.fixtures";
import { MapLayerUpdates } from "@/views/GisApp/layers/MapLayerUpdates/MapLayerUpdates";
import { createQueryableLayer } from "@/views/GisApp/layers/useMapLayersData/useMapLayersData.fixtures";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";

/** The clinics' risk group, which their categorical layer is colored by. */
export const RISK_COLUMN = createTextQueryColumn("risk_group");
const CASES_COLUMN = createTextQueryColumn("cases");
const STROKE = { width: 1, color: "#ffffff" };
const NO_DATA = { color: "#ced4da", label: "" };

/** Three clinics at one city's center, as unmatched addresses leave them. */
export const CLINIC_ROWS = [
  { risk_group: "High", cases: 2 },
  { risk_group: "High", cases: 4 },
  { risk_group: "Low", cases: 9 },
].map((row) => {
  return { ...row, lat: 40, lon: -73, location_match: "City center" };
});

const RISK_COLOR: Extract<MapLayer.Color, { type: "categorical" }> = {
  type: "categorical",
  value: { type: "queryColumn", column: RISK_COLUMN.id },
  categories: [
    { value: "High", color: "#0072b2", label: "" },
    { value: "Low", color: "#e69f00", label: "" },
  ],
  other: { color: "#969696", label: "Other" },
  noData: NO_DATA,
};

function _createClinicLayer(
  symbology: MapLayer.Standard["symbology"],
): MapLayer.T {
  const base = createQueryableLayer();
  return {
    ...base,
    source: {
      ...base.source,
      queryColumns: [...base.source.queryColumns, RISK_COLUMN, CASES_COLUMN],
    },
    symbology,
  };
}

/** Clinics drawn as circles colored by risk group. */
export const RISK_COLORED_LAYER = _createClinicLayer({
  type: "circle",
  radius: 6,
  stroke: STROKE,
  color: RISK_COLOR,
});

/** An edit that replaces part of a legend, and the legend it leads to. */
export type LegendEdit = {
  edit: string;
  layer: MapLayer.T;
  update: (layer: MapLayer.T) => MapLayer.T;
  expectedLegend: Partial<MapLayer.T["legend"]>;
};

/** One edit for each part of a legend that is derived from the data. */
export const LEGEND_EDITS: readonly LegendEdit[] = [
  {
    edit: "recoloring its categories",
    layer: RISK_COLORED_LAYER,
    update: (layer) => {
      return MapLayerUpdates.withLayerColor({
        layer,
        color: {
          ...RISK_COLOR,
          categories: [
            { value: "High", color: "#d55e00", label: "" },
            { value: "Low", color: "#009e73", label: "" },
          ],
        },
      });
    },
    expectedLegend: {
      entries: [
        { type: "value", color: "#d55e00", label: "High", count: 2 },
        { type: "value", color: "#009e73", label: "Low", count: 1 },
      ],
    },
  },
  {
    edit: "changing its class breaks",
    layer: _createClinicLayer({
      type: "circle",
      radius: 6,
      stroke: STROKE,
      color: {
        type: "graduated",
        value: { type: "queryColumn", column: CASES_COLUMN.id },
        ramp: ["#ffeeee", "#ff0000"],
        classLabels: [undefined, undefined],
        classification: { method: "manual", breaks: [3] },
        normalization: undefined,
        noData: NO_DATA,
      },
    }),
    update: (layer) => {
      return MapLayerUpdates.withManualBreaks({ layer, breaks: [5] });
    },
    expectedLegend: {
      breaks: [
        expect.objectContaining({ upper: 5 }),
        expect.objectContaining({ lower: 5 }),
      ],
      entries: [
        { type: "value", color: "#ffeeee", label: "< 5", count: 2 },
        { type: "value", color: "#ff0000", label: "≥ 5", count: 1 },
      ],
    },
  },
  {
    edit: "resizing its symbols",
    layer: _createClinicLayer({
      type: "proportionalSymbol",
      value: CASES_COLUMN.id,
      minRadius: 4,
      maxRadius: 20,
      scale: "sqrt",
      stroke: STROKE,
      color: { type: "single", color: "#0072b2" },
    }),
    update: (layer) => {
      return MapLayerUpdates.withMaxSymbolRadius({ layer, maxRadius: 30 });
    },
    expectedLegend: {
      sizeStops: expect.arrayContaining([
        { value: 9, radiusPx: 30, label: "9" },
      ]),
    },
  },
];
