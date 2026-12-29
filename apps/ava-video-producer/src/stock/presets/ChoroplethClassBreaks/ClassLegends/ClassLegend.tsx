import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SCHEME_CARDS } from "../classBreakPlaces.constants";
import { useClassBreakStroke } from "../useClassBreakStroke";
import { ClassLegendClasses } from "./ClassLegendClasses";
import { ClassLegendHeading } from "./ClassLegendHeading";
import type { Input } from "../ChoroplethClassBreaks.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: 0 | 1;
  accent: string;
  isCurrent: boolean;
};

const { left, width, height } = SCHEME_CARDS;

/** A scheme with its two classes. The current one stands on a full card. */
export function ClassLegend({
  input,
  index,
  accent,
  isCurrent,
}: Readonly<Props>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const rx = GraphicThemeHooks.useGraphicShapeScales().corner(corner.cell);
  const strokeWidth = useClassBreakStroke("hairline");
  const top = SCHEME_CARDS.top + index * SCHEME_CARDS.pitch;
  const box = { left, top, width, height, radius: rx, stroke: strokeWidth / 2 };
  const card = isCurrent ? "surface" : undefined;
  return (
    <g data-class-legend-index={index}>
      <SteadyRect
        data-scheme-card={index}
        {...{ x: left, y: top, width, height, rx, strokeWidth }}
        fill={isCurrent ? color.surface : "none"}
        stroke={isCurrent ? color.highlight : color.line}
      />
      <ClassLegendHeading {...{ input, index, box, card }} />
      <ClassLegendClasses {...{ input, index, accent, box, card }} />
    </g>
  );
}
