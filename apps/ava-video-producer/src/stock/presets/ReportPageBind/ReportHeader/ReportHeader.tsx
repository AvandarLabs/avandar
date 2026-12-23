import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReportHeaderCopy } from "./ReportHeaderCopy";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof ReportHeaderCopy> & { opacity: number };
/** The title strip, whose lower edge is the first page's upper edge. */
export function ReportHeader({ opacity, ...copy }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { x, y, width, height } = copy.layout.header;
  return (
    <g data-report-header="first-page" opacity={opacity}>
      <StockRect
        data-header-paper="first-page"
        x={x}
        y={y}
        width={width}
        height={height}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.hairline)}
      />
      <ReportHeaderCopy {...copy} />
    </g>
  );
}
