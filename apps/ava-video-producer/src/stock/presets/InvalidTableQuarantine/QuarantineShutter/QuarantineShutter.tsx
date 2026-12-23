import { SketchedShape } from "../../../primitives/SketchedShape";
import { StockRect } from "../../../primitives/StockRect";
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

/** The closed cover over the rows: nothing behind it can be read. */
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
      {/* A theme may name a see-through panel colour, so the ground is
          painted under it to keep the rows hidden. */}
      <rect data-read-shutter="true" {...box} fill={tokens.color.ground} />
      <StockRect
        {...box}
        fill={tokens.color.elevated}
        stroke={tokens.color.highlight}
      />
      {_getJointHeights(box).map((jointY, index) => {
        return (
          <SketchedShape
            key={index}
            shape={{ kind: "path", d: `M${x} ${jointY} h${width}` }}
            profile={tokens.sketch.shape}
            stroke={tokens.color.line}
            strokeWidth={scales.stroke(tokens.stroke.default)}
          />
        );
      })}
      <g data-shutter-slat="true">
        <SketchedShape
          shape={{ kind: "path", d: `M${x} ${bottom} h${width}` }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.highlight}
          strokeWidth={scales.stroke(tokens.stroke.heavy)}
        />
      </g>
    </>
  );
}
