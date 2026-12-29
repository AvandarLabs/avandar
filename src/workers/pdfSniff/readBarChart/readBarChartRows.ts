import { assembleLabels } from "../assembleLabels/assembleLabels";
import { findPlotFrame } from "../findPlotFrame/findPlotFrame";
import { normalizeCellValue } from "../normalizeCellValue/normalizeCellValue";
import { partitionTextByFrame } from "../partitionTextByFrame/partitionTextByFrame";
import type { AssembledQuantity } from "../assembleQuantities/assembleQuantities";
import type { AxisTick } from "../calibrateAxis/calibrateAxis";
import type { Bar, BarFamily } from "../findBarFamily/findBarFamily";
import type {
  AssembledLabel,
  RegionGeometry,
  TextItem,
} from "../pdfSniff.types";

/** Where the numbers behind the value axis came from. */
export type TickSource = "hints" | "axis" | "labels";

/** Resolved axis ticks and any scaffolding text items consumed for them. */
export type ValueScale = {
  source: TickSource;
  ticks: readonly AxisTick[];
  /** Tick labels the chart printed, which are scaffolding rather than rows. */
  consumed: readonly TextItem[];
};

/** One grouped bar-chart category row pairing bar, label, and quantity. */
export type BarChartRow = {
  label: string;
  /** The bar on this row, if the chart drew one. */
  bar: Bar | undefined;
  /** The figure printed on this row, if the chart printed one. */
  quantity: AssembledQuantity | undefined;
  /** Where this row sits along the category axis. */
  category: number;
};

/** Parses a quantity value as a finite number, or undefined if non-numeric. */
export function barNumericValue(
  quantity: AssembledQuantity,
): number | undefined {
  const value = Number(quantity.value);
  return Number.isFinite(value) ? value : undefined;
}

function _isNumeric(text: string): boolean {
  return Number.isFinite(Number(normalizeCellValue(text)));
}

/** The coordinate the category axis runs along: y for bars, x for columns. */
function _categoryOfItem({
  item,
  family,
}: {
  item: TextItem;
  family: BarFamily;
}): number {
  return family.orientation === "bar"
    ? item.y + item.height / 2
    : item.x + item.width / 2;
}

function _categoryOfLabel({
  label,
  family,
}: {
  label: AssembledLabel;
  family: BarFamily;
}): number {
  return family.orientation === "bar" ? label.cy : label.cx;
}

function _categorySpan({
  bar,
  family,
}: {
  bar: Bar;
  family: BarFamily;
}): [number, number] {
  return family.orientation === "bar"
    ? [bar.bbox[1], bar.bbox[3]]
    : [bar.bbox[0], bar.bbox[2]];
}

function _barAt({
  category,
  family,
}: {
  category: number;
  family: BarFamily;
}): Bar | undefined {
  return family.bars.find((bar) => {
    const [low, high] = _categorySpan({ bar, family });
    return category >= low && category <= high;
  });
}

function _thickness(family: BarFamily): number {
  const first = family.bars[0];
  if (first === undefined) {
    return 0;
  }
  const [low, high] = _categorySpan({ bar: first, family });
  return high - low;
}

function _rowAtCategory(params: {
  category: number;
  family: BarFamily;
  rowOf: Map<Bar | number, BarChartRow>;
  tolerance: number;
}): BarChartRow {
  const { category, family, rowOf, tolerance } = params;
  const bar = _barAt({ category, family });
  if (bar !== undefined) {
    return rowOf.get(bar)!;
  }
  const nearby = [...rowOf.keys()].find((key) => {
    return typeof key === "number" && Math.abs(key - category) <= tolerance;
  });
  const key = nearby ?? category;
  const row = rowOf.get(key) ?? {
    label: "",
    bar: undefined,
    quantity: undefined,
    category,
  };
  rowOf.set(key, row);
  return row;
}

function _initialRowsByBar(family: BarFamily): Map<Bar | number, BarChartRow> {
  return new Map<Bar | number, BarChartRow>(
    family.bars.map((bar) => {
      return [
        bar,
        {
          label: "",
          bar,
          quantity: undefined,
          category: bar.categoryCenter,
        },
      ];
    }),
  );
}

/**
 * Groups a region's bars, names and figures into category rows.
 *
 * Every bar is a row before any text is read, because a bar with no figure
 * beside it is the case this reader exists for. A name and a figure that line
 * up with each other on a row where nothing was drawn are a row too: a pillar
 * funded at zero has a name, a printed `0`, and nothing to draw.
 */
export function buildBarChartRows(
  family: BarFamily,
  labelItems: readonly TextItem[],
  quantities: readonly AssembledQuantity[],
): BarChartRow[] {
  const labels = assembleLabels(labelItems);
  const rowOf = _initialRowsByBar(family);
  const tolerance = Math.max(_thickness(family), 1) / 2;

  labels.forEach((label) => {
    const row = _rowAtCategory({
      category: _categoryOfLabel({ label, family }),
      family,
      rowOf,
      tolerance,
    });
    // The first name on a row wins it. A second one is an annotation printed
    // inside the plot, not a competing category.
    if (row.label === "") {
      row.label = label.text;
    }
  });
  quantities.forEach((quantity) => {
    const row = _rowAtCategory({
      category: _categoryOfItem({ item: quantity.item, family }),
      family,
      rowOf,
      tolerance,
    });
    row.quantity ??= quantity;
  });

  return [...rowOf.values()].sort((left, right) => {
    return family.orientation === "bar"
      ? right.category - left.category
      : left.category - right.category;
  });
}

/** Numeric ticks printed along the value axis of a framed chart. */
function _axisScale({
  region,
  family,
}: {
  region: RegionGeometry;
  family: BarFamily;
}): Omit<ValueScale, "source"> {
  const frame = findPlotFrame(region);
  if (frame === undefined) {
    return { ticks: [], consumed: [] };
  }
  const partition = partitionTextByFrame(region, frame);
  const items = (
    family.orientation === "bar" ? partition.xTicks : partition.yTicks
  ).filter((item) => {
    return _isNumeric(item.text);
  });
  return {
    ticks: items.map((item) => {
      return {
        position:
          family.orientation === "bar" ? item.x + item.width / 2 : item.y,
        value: Number(normalizeCellValue(item.text)),
      };
    }),
    consumed: items,
  };
}

/**
 * What the value axis is fitted through.
 *
 * A user's two points beat the document, the document's own axis beats the
 * figures printed on the bars, and the printed figures come last because a
 * chart that rounds 3,041,000 to `3M` calibrates to that rounding.
 */
export function resolveBarValueScale(
  region: RegionGeometry,
  family: BarFamily,
  rows: readonly BarChartRow[],
  hints: readonly AxisTick[],
): ValueScale {
  if (hints.length >= 2) {
    return { source: "hints", ticks: hints, consumed: [] };
  }
  const axis = _axisScale({ region, family });
  if (axis.ticks.length >= 2) {
    return { source: "axis", ...axis };
  }
  return {
    source: "labels",
    consumed: [],
    ticks: rows.flatMap((row) => {
      const value = row.quantity && barNumericValue(row.quantity);
      return row.bar === undefined || value === undefined
        ? []
        : [{ position: row.bar.freeEdge, value }];
    }),
  };
}
