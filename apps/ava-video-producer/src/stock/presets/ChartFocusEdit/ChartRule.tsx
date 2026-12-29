import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getDashFromOpenings } from "./getDashFromOpenings";
import { useChartLine } from "./useChartLine";
import type { ReactNode } from "react";

/** The box of a label that a rule may have to make room for. */
export type LabelBox = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

type Props = {
  /** Names the rule in the markup. */
  name: string;
  x: number;
  top: number;
  bottom: number;
  stroke: string;
  /** Every label that may stand on the rule on this frame. */
  labels: readonly LabelBox[];
};

/** The free space between a label and the ends of an open rule. */
const CLEARANCE = 2;
/** How far a hand-drawn line may stray from its place. */
const STRAY = 1.5;

/**
 * An upright rule of the chart's scale. Where a label stands on it, or passes
 * over it, the rule is open for as long as they would touch, so that no line
 * runs through a name or a number.
 */
export function ChartRule({
  name,
  x,
  top,
  bottom,
  stroke,
  labels,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useChartLine();
  const stray = sketch.shape.roughness > 0 ? STRAY : 0;
  const reach = strokeWidth / 2 + CLEARANCE + stray;
  const openings = labels
    .filter(({ left, right }) => {
      return left - reach < x && right + reach > x;
    })
    .map((label) => {
      const space = CLEARANCE + stray;
      return { top: label.top - space, bottom: label.bottom + space };
    });
  return (
    <g data-rule={name}>
      <SteadyShape
        shape={{ kind: "line", x1: x, x2: x, y1: top, y2: bottom }}
        profile={sketch.shape}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={getDashFromOpenings({ top, bottom, openings })}
      />
    </g>
  );
}
