import { propEq } from "@avandar/utils";
import { useMemo, useState } from "react";
import { areCellsOrderedNumbers } from "@/lib/ui/viz/axis/categoryAxis/areCellsOrderedNumbers/areCellsOrderedNumbers";
import { CategoryAxisTick } from "@/lib/ui/viz/axis/categoryAxis/CategoryAxisTick/CategoryAxisTick";
import { ChartGeometryObserver } from "@/lib/ui/viz/axis/categoryAxis/ChartGeometryObserver";
import { makeCategoryAxisLayoutFromLabels } from "@/lib/ui/viz/axis/categoryAxis/makeCategoryAxisLayoutFromLabels/makeCategoryAxisLayoutFromLabels";
import { measureLabelWidth } from "@/lib/ui/viz/axis/categoryAxis/measureLabelWidth/measureLabelWidth";
import type { AxisStyle } from "$/models/vizs/ChartStyle.types";
import type { XYSeries } from "$/models/vizs/UiVizConfig/UiVizConfig.types";
import type { CategoryAxisLayout } from "@/lib/ui/viz/axis/categoryAxis/CategoryAxisLayout.types";
import type { ChartGeometry } from "@/lib/ui/viz/axis/categoryAxis/ChartGeometryObserver";
import type { UnknownDataFrame } from "@avandar/utils";
import type { XAxisProps, XAxisTickContentProps } from "recharts";

type UseCategoryAxisLayoutParams = {
  data: Readonly<UnknownDataFrame>;
  xAxisKey: string;
  series: readonly XYSeries[];
  xAxisStyle: Readonly<AxisStyle> | undefined;

  /** Labels a date. Undefined when the X column does not hold dates. */
  dateFormatter: ((value: unknown) => string) | undefined;
};

type CategoryAxisLayoutResult = {
  /** Undefined until the chart has measured itself. */
  xAxisLayoutProps: Omit<XAxisProps, "ref"> | undefined;

  /** Must be rendered inside the chart, or the layout never arrives. */
  geometryObserver: JSX.Element | null;
};

function _makeXAxisProps({
  layout,
  tickColor,
}: Readonly<{
  layout: CategoryAxisLayout;
  tickColor: string | undefined;
}>): Omit<XAxisProps, "ref"> {
  return {
    height: layout.height,
    interval: layout.everyNth - 1,
    padding: layout.padding,
    tick: ({ x, y, payload }: XAxisTickContentProps) => {
      const label = layout.labels[payload.index];
      return label === undefined ? null : (
        <CategoryAxisTick
          x={Number(x)}
          y={Number(y)}
          angle={layout.angle}
          color={tickColor ?? "currentColor"}
          label={label}
        />
      );
    },
  };
}

function _makeLabels({
  cells,
  dateFormatter,
}: Readonly<{
  cells: readonly unknown[];
  dateFormatter: UseCategoryAxisLayoutParams["dateFormatter"];
}>): string[] {
  return cells.map((cell) => {
    return dateFormatter === undefined
      ? String(cell ?? "")
      : dateFormatter(cell);
  });
}

/**
 * Lays out the X axis labels of a bar, line, area, or mixed chart so they
 * fit its real size, and keeps them fitting as it resizes. Pass
 * `xAxisLayoutProps` to the chart's X axis and render `geometryObserver`
 * inside the chart.
 */
export function useCategoryAxisLayout({
  data,
  xAxisKey,
  series,
  xAxisStyle,
  dateFormatter,
}: Readonly<UseCategoryAxisLayoutParams>): CategoryAxisLayoutResult {
  const [geometry, setGeometry] = useState<ChartGeometry | undefined>(
    undefined,
  );
  const isHidden = xAxisStyle?.hide ?? false;
  const fixedAngle = xAxisStyle?.tickAngle;
  const slotType = series.some(propEq("renderAs", "bar")) ? "band" : "point";

  const layout = useMemo(() => {
    if (geometry === undefined || isHidden || data.length === 0) {
      return undefined;
    }
    const cells = data.map((row) => {
      return row[xAxisKey];
    });
    return makeCategoryAxisLayoutFromLabels({
      labels: _makeLabels({ cells, dateFormatter }),
      geometry,
      slotType,
      fixedAngle,
      isOrdered: dateFormatter !== undefined || areCellsOrderedNumbers(cells),
      measureText: (text) => {
        return measureLabelWidth({ text, font: geometry.font });
      },
    });
  }, [data, xAxisKey, geometry, isHidden, slotType, fixedAngle, dateFormatter]);

  const tickColor = xAxisStyle?.tickColor;
  const xAxisLayoutProps = useMemo(() => {
    return layout === undefined
      ? undefined
      : _makeXAxisProps({ layout, tickColor });
  }, [layout, tickColor]);

  return {
    xAxisLayoutProps,
    geometryObserver: isHidden ? null : (
      <ChartGeometryObserver onGeometryChange={setGeometry} />
    ),
  };
}
