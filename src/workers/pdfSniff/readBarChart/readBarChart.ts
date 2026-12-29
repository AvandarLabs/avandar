import { prop } from "@avandar/utils";
import { assembleQuantities } from "../assembleQuantities/assembleQuantities";
import {
  applyCalibration,
  calibrateAxis,
  invertCalibration,
} from "../calibrateAxis/calibrateAxis";
import { findBarFamily } from "../findBarFamily/findBarFamily";
import {
  barNumericValue,
  buildBarChartRows,
  resolveBarValueScale,
} from "./readBarChartRows";
import type { AxisCalibration, AxisTick } from "../calibrateAxis/calibrateAxis";
import type {
  BBox,
  ChartAxisFit,
  ExtractedTable,
  PdfCellFlag,
  PdfValueUnit,
  RegionGeometry,
} from "../pdfSniff.types";
import type { BarChartRow, TickSource, ValueScale } from "./readBarChartRows";

/**
 * How far a printed figure may sit from the length its own bar was drawn at
 * before we say so. Two points is under a fifth of a bar's thickness on the
 * charts this was measured against, and well inside the rounding a chart that
 * prints `3M` for 3,041,000 already carries.
 */
const RESIDUAL_TOLERANCE = 2;

function _chartAxis({
  calibration,
  ticks,
}: {
  calibration: AxisCalibration;
  ticks: readonly AxisTick[];
}): ChartAxisFit {
  const values = ticks.map(prop("value"));
  return {
    min: Math.min(...values),
    max: Math.max(...values),
    scale: calibration.scale,
    tickCount: ticks.length,
    maxResidual: calibration.maxResidual,
  };
}

type Reading = {
  value: string;
  unit: PdfValueUnit | undefined;
  bbox: BBox;
};

/**
 * What one row reports, and where it was read from.
 *
 * A printed figure is reported as printed. The calibration is not used to
 * overwrite it, because the document's own number is the better record of
 * what the chart means and our arithmetic is only as good as the fit. The
 * calibration's job on a labelled row is to check it; on an unlabelled row it
 * is the only reading there is.
 */
function _readingFor({
  row,
  calibration,
}: {
  row: BarChartRow;
  calibration: AxisCalibration | undefined;
}): Reading | undefined {
  if (row.quantity !== undefined) {
    return {
      value: row.quantity.value,
      unit: row.quantity.unit,
      bbox: row.quantity.bbox,
    };
  }
  if (row.bar === undefined || calibration === undefined) {
    return undefined;
  }
  return {
    value: String(Math.round(applyCalibration(calibration, row.bar.freeEdge))),
    unit: "n",
    bbox: row.bar.bbox,
  };
}

/** How far a row's printed figure is from the length its bar was drawn at. */
function _residualOf({
  row,
  calibration,
}: {
  row: BarChartRow;
  calibration: AxisCalibration | undefined;
}): number | undefined {
  const value = row.quantity && barNumericValue(row.quantity);
  if (
    row.bar === undefined ||
    calibration === undefined ||
    value === undefined
  ) {
    return undefined;
  }
  const expected = invertCalibration(calibration, value);
  return expected === undefined
    ? undefined
    : Math.abs(expected - row.bar.freeEdge);
}

function _flagsFor({
  row,
  rowIndex,
  calibration,
  source,
}: {
  row: BarChartRow;
  rowIndex: number;
  calibration: AxisCalibration | undefined;
  source: TickSource;
}): PdfCellFlag[] {
  if (row.bar !== undefined && row.label === "") {
    return [
      {
        rowIndex,
        columnIndex: 0,
        reason: "unmatched_label",
        detail:
          "This bar was measured but has no name beside it, so there is " +
          "nothing to say what it counts.",
      },
    ];
  }
  /*
   * A per-row disagreement is only worth reporting when the scale came from
   * somewhere other than these same figures. Fitted through the bar labels,
   * least squares spreads one wrong label's error across every row, and
   * flagging all of them would name the innocent as often as the guilty. That
   * case is reported once, about the chart.
   */
  const residual =
    source === "labels" ? undefined : _residualOf({ row, calibration });
  if (residual === undefined || residual <= RESIDUAL_TOLERANCE) {
    return [];
  }
  return [
    {
      rowIndex,
      columnIndex: 1,
      reason: "high_residual",
      detail:
        `"${row.label}" is printed as ${row.quantity?.text ?? ""}, but its ` +
        `bar was drawn ${residual.toFixed(1)} pt from where that value ` +
        "belongs on the scale. Check it against the page.",
    },
  ];
}

function _regionFlags({
  calibration,
  scale,
}: {
  calibration: AxisCalibration;
  scale: ValueScale;
}): PdfCellFlag[] {
  if (calibration.maxResidual <= RESIDUAL_TOLERANCE) {
    return [];
  }
  return [
    {
      rowIndex: -1,
      columnIndex: -1,
      reason: "high_residual",
      detail:
        `The bars do not all sit on one scale: the best fit through ` +
        `${scale.ticks.length} of them is out by ` +
        `${calibration.maxResidual.toFixed(1)} pt. At least one bar and the ` +
        "figure printed against it disagree. Check them against the page.",
    },
  ];
}

type BuildBarChartTableOptions = {
  regionId: string;
  pageIndex: number;
  readable: ReadonlyArray<{ row: BarChartRow; reading: Reading }>;
  calibration: AxisCalibration | undefined;
  scale: ValueScale;
};

function _buildBarChartTable(
  params: BuildBarChartTableOptions,
): ExtractedTable {
  const { regionId, pageIndex, readable, calibration, scale } = params;
  return {
    regionId,
    cells: [
      ["label", "value"],
      ...readable.map(({ row, reading }) => {
        return [row.label, reading.value];
      }),
    ],
    headerRows: 1,
    flags: [
      ...readable.flatMap(({ row }, rowIndex) => {
        return _flagsFor({
          row,
          rowIndex,
          calibration,
          source: scale.source,
        });
      }),
      ...(calibration === undefined
        ? []
        : _regionFlags({ calibration, scale })),
    ],
    extractedBy: "rules",
    rowProvenance: readable.map(({ reading }) => {
      return { page: pageIndex, bbox: reading.bbox };
    }),
    rowUnits: readable.map(({ reading }) => {
      return reading.unit;
    }),
    ...(calibration === undefined
      ? {}
      : { chartAxis: _chartAxis({ calibration, ticks: scale.ticks }) }),
  };
}

/** Options for {@link readBarChart}. */
export type BarChartOptions = {
  regionId: string;
  /** Two or more (position, value) points on the value axis, from the user. */
  valueAxisHints?: readonly AxisTick[];
};

/**
 * Reads a bar or column chart from the rectangles it was drawn with.
 *
 * This exists because proximity pairing reads a bar chart by accident. The
 * OCHA funding chart's pillar names sit in a column 90 to 180 points left of
 * their own figures while the rows are 23 points apart, so five of its six
 * amounts were nearer some other pillar's name than a comfortable margin
 * allows, and all five were flagged as near-ties. A bar says which row it is
 * on, so the association stops being a distance contest.
 *
 * Values the chart printed are reported as printed, and the geometry is used
 * to check them. Only a bar with no figure beside it is read off the scale.
 *
 * Returns `undefined` when the region holds no bar family, or when nothing
 * calibrates the value axis and no figure is printed either, so the caller
 * falls through to reading the text.
 */
export function readBarChart(
  region: RegionGeometry,
  options: BarChartOptions,
): ExtractedTable | undefined {
  const family = findBarFamily(region);
  if (family === undefined) {
    return undefined;
  }
  const hints = options.valueAxisHints ?? [];
  const scaleText = resolveBarValueScale(region, family, [], hints);
  const { quantities, labelItems } = assembleQuantities(
    region.textItems.filter((item) => {
      return !scaleText.consumed.includes(item);
    }),
  );
  const rows = buildBarChartRows(family, labelItems, quantities);
  const scale =
    scaleText.ticks.length >= 2
      ? scaleText
      : resolveBarValueScale(region, family, rows, hints);
  const calibration = calibrateAxis(scale.ticks);

  const readable = rows.flatMap((row) => {
    const reading = _readingFor({ row, calibration });
    return reading === undefined ? [] : [{ row, reading }];
  });
  if (readable.length === 0) {
    return undefined;
  }

  return _buildBarChartTable({
    regionId: options.regionId,
    pageIndex: region.pageIndex,
    readable,
    calibration,
    scale,
  });
}
