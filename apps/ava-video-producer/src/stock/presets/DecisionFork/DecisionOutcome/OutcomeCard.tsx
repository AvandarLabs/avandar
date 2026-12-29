import { StockRect } from "../../../primitives/StockRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  x: number;
  fill: string;
  stroke: string;
  strokeOpacity?: number;
  fillOpacity?: number;
};
/** The card's authored dimensions shared with its text budget. */
export const OUTCOME_CARD = {
  /** Top edge of each outcome card in canvas pixels. */
  y: 424,
  /** Card width in canvas pixels. */
  width: 208,
  /** Card height in canvas pixels. */
  height: 94,
} as const;

/** The outcome card's outline, drawn once plain and once in the accent. */
export function OutcomeCard({
  x,
  fill,
  stroke,
  strokeOpacity,
  fillOpacity,
}: Readonly<Props>): ReactNode {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "DecisionFork",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <StockRect
      x={x - OUTCOME_CARD.width / 2}
      {...OUTCOME_CARD}
      rx={scales.corner(style.outcomeRadius)}
      fill={fill}
      fillOpacity={fillOpacity}
      stroke={stroke}
      strokeOpacity={strokeOpacity}
      strokeWidth={scales.stroke(style.outcomeStrokeWidth)}
    />
  );
}
