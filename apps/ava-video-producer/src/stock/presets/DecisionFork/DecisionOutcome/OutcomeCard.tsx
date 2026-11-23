import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DECISION_GEOMETRY } from "../decisionGeometry";
import type { ReactNode } from "react";

type Props = {
  x: number;
  fill: string;
  stroke: string;
  strokeOpacity?: number;
};
/** The outcome card's outline, drawn once plain and once in the accent. */
export function OutcomeCard({
  x,
  fill,
  stroke,
  strokeOpacity,
}: Readonly<Props>): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "DecisionFork",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <StockRect
      x={x - DECISION_GEOMETRY.outcome.halfWidth}
      y={DECISION_GEOMETRY.outcome.top}
      width={DECISION_GEOMETRY.outcome.width}
      height={DECISION_GEOMETRY.outcome.height}
      rx={scales.corner(style.outcomeRadius)}
      fill={fill}
      stroke={stroke}
      strokeOpacity={strokeOpacity}
      strokeWidth={scales.stroke(style.outcomeStrokeWidth)}
    />
  );
}
