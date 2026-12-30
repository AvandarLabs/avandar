import { PaintedFitText } from "../../../primitives/FitText/PaintedFitText/PaintedFitText";
import type { PaintedTextPosition } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { ChartLabelFit } from "./chartLabels.types";
import type { ReactNode } from "react";

type Props = {
  /** The measured label. Undefined paints nothing. */
  label: ChartLabelFit | undefined;
  /** Local coordinates, when an SVG group supplies the place. */
  position?: PaintedTextPosition;
  /** The data text role's color by default. */
  color?: string;
};

/**
 * Paints a measured label at its own size, which may lie between the fixed
 * sizes that text is measured in. It is scaled around its first baseline.
 */
export function PaintedChartLabel({
  label,
  position,
  color,
}: Readonly<Props>): ReactNode {
  if (!label) {
    return null;
  }
  const { fitted, scale } = label;
  if (scale === 1) {
    return <PaintedFitText fitted={fitted} position={position} color={color} />;
  }
  const { x, y } = position ?? fitted.slot;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <PaintedFitText fitted={fitted} position={{ x: 0, y: 0 }} color={color} />
    </g>
  );
}
