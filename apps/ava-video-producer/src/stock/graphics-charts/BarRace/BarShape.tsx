import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BarBody } from "./BarBody";
import { BarGround } from "./BarGround";
import { BarHatch } from "./BarHatch";
import { BAR_CORNER, PLOT } from "./BarRace.constants";
import type { BarColors } from "./BarRace.types";
import type { BarDrawing } from "./raceGeometry/getRaceDrawing/getRaceDrawing";
import type { ReactNode } from "react";

type Props = {
  id: string;
  barIndex: number;
  drawing: BarDrawing;
  colors: BarColors;
  tickWidth: number;
};

/**
 * One bar with its fill, wash, hatch, outline and end tick. A single mask
 * holds all of them inside the ground that belongs to this bar.
 */
export function BarShape({
  id,
  barIndex,
  drawing,
  colors,
  tickWidth,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const corner = GraphicThemeHooks.useGraphicShapeScales().corner(BAR_CORNER);
  const { value, box } = drawing;
  const tickX = Math.max(PLOT.left, box.right - tickWidth / 2);
  const [groundId, hatchId] = [`${id}-ground`, `${id}-hatch`];
  return (
    <g mask={`url(#${groundId})`} data-bar={barIndex} data-bar-value={value}>
      <BarGround id={groundId} drawing={drawing} />
      <BarHatch id={hatchId} y={box.top} {...{ barIndex }} />
      {value > 0 ? <BarBody {...{ drawing, colors, hatchId }} /> : null}
      <SteadyShape
        shape={{
          kind: "line",
          x1: tickX,
          y1: box.top + corner,
          x2: tickX,
          y2: box.bottom - corner,
        }}
        profile={sketch.shape}
        stroke={colors.mark}
        strokeWidth={tickWidth}
      />
    </g>
  );
}
