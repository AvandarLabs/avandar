import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { QUARANTINE_LAYOUT } from "../InvalidTableQuarantine.constants";
import type { QuarantineState } from "../getQuarantineStateFromFrame";
import type { ReactNode } from "react";

/** Distance between the joints that move with the shutter. */
const SLAT_PITCH = 50;

type Props = Pick<QuarantineState, "cover">;

/** Heights of the joints above the lower edge, nearest to it first. */
function _getJointHeights({
  y,
  height,
}: Readonly<{ y: number; height: number }>): number[] {
  return Array.from(
    { length: Math.ceil(height / SLAT_PITCH) - 1 },
    (_, index) => {
      return y + height - (index + 1) * SLAT_PITCH;
    },
  );
}

/**
 * The cover over the rows. `QuarantineTableFrame` leaves out what is behind
 * it, so nothing shows through even where a theme's panel color is thin.
 */
export function QuarantineShutter({ cover }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (cover === 0) {
    return null;
  }
  const { x, y, width, height } = QUARANTINE_LAYOUT.rows;
  const box = { x, y, width, height: height * cover };
  const bottom = y + box.height;
  return (
    <>
      <SteadyRect
        data-read-shutter="true"
        {...box}
        fill={tokens.color.elevated}
        stroke={tokens.color.highlight}
      />
      {_getJointHeights(box).map((jointY, index) => {
        return (
          <SteadyShape
            key={index}
            shape={{ kind: "path", d: `M${x} ${jointY} h${width}` }}
            profile={tokens.sketch.shape}
            stroke={tokens.color.line}
            strokeWidth={scales.stroke(tokens.stroke.default)}
          />
        );
      })}
      <g data-shutter-slat="true">
        <SteadyShape
          shape={{ kind: "path", d: `M${x} ${bottom} h${width}` }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.highlight}
          strokeWidth={scales.stroke(tokens.stroke.heavy)}
        />
      </g>
    </>
  );
}
