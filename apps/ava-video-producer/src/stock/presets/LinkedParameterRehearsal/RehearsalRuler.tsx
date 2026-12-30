import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RehearsalEndLabel } from "./RehearsalEndLabel";
import { RULER } from "./rehearsalLayout.constants";
import type { LanePath } from "./RehearsalReadout";
import type { ReactNode } from "react";

type Props = {
  min: number;
  max: number;
  y: number;
  lane: LanePath;
};

/** The widest line that stays clear of the numbers at its ends. */
const MOST_STROKE = 4;

/** A fixed range with the number at either end. */
export function RehearsalRuler({
  min,
  max,
  y,
  lane,
}: Readonly<Props>): ReactNode {
  const { color, sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { left, right, tick } = RULER;
  const [top, bottom] = [y - tick, y + tick];
  return (
    <>
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${left} ${y} H${right} M${left} ${top} V${bottom} M${right} ${top} V${bottom}`,
        }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={Math.min(scales.stroke(stroke.default), MOST_STROKE)}
      />
      <RehearsalEndLabel end="min" value={min} {...{ y, lane }} />
      <RehearsalEndLabel end="max" value={max} {...{ y, lane }} />
    </>
  );
}
