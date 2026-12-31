import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useChartHeight, usePlotArea } from "recharts";
import { AXIS_TICK_FONT_SIZE } from "@/lib/ui/viz/ChartConstants";
import type { PlotGeometry } from "@/lib/ui/viz/axis/categoryAxis/CategoryAxisLayout.types";

/** What a chart measured about itself, for laying out its X axis labels. */
export type ChartGeometry = PlotGeometry & {
  /** The font its axis labels use, as a CSS `font` value. */
  font: string;

  /** Whether the chart's SVG inherits a right-to-left writing direction. */
  isRtl: boolean;
};

type Props = {
  /** Called on the first draw, on resize, and when a web font has loaded. */
  onGeometryChange: (geometry: ChartGeometry) => void;
};

/**
 * Reports a chart's plot size and font to the component that draws the
 * chart. Render it as a child of a Recharts or Mantine chart, because
 * Recharts only shares its measurements with components inside the chart. It
 * draws nothing.
 */
export function ChartGeometryObserver({
  onGeometryChange,
}: Readonly<Props>): JSX.Element {
  const elementRef = useRef<SVGGElement>(null);
  const chartHeight = useChartHeight();
  const plotArea = usePlotArea();
  const plotLeft = plotArea?.x;
  const plotWidth = plotArea?.width;

  const reportGeometry = useCallback(() => {
    if (
      elementRef.current === null ||
      chartHeight === undefined ||
      plotLeft === undefined ||
      plotWidth === undefined ||
      plotWidth <= 0
    ) {
      return;
    }
    const { direction, fontFamily, fontWeight } = getComputedStyle(
      elementRef.current,
    );
    onGeometryChange({
      chartHeight,
      plotLeft,
      plotWidth,
      font: `${fontWeight} ${AXIS_TICK_FONT_SIZE}px ${fontFamily}`,
      isRtl: direction === "rtl",
    });
  }, [chartHeight, plotLeft, plotWidth, onGeometryChange]);

  // A layout effect reports before the browser paints, so the chart never
  // shows its labels in the wrong place first.
  useLayoutEffect(reportGeometry, [reportGeometry]);

  useEffect(
    function observeFontLoading() {
      // Some browsers and test environments have no font loading API.
      const fonts = elementRef.current?.ownerDocument.fonts;
      fonts?.addEventListener("loadingdone", reportGeometry);
      return () => {
        fonts?.removeEventListener("loadingdone", reportGeometry);
      };
    },
    [reportGeometry],
  );

  return <g ref={elementRef} />;
}
