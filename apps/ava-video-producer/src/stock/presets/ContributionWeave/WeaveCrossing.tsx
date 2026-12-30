import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getWeaveJoint } from "./weaveGeometryHelpers";
import type { Input } from "./ContributionWeave.schema";
import type { ReactNode } from "react";

type Props = {
  warp: Input["warp"][number];
  column: number;
  row: number;
  weft: Input["weft"][number];
  input: Input;
  id: string;
};
/** The visible patch owns the crossing above the perpendicular band. */
export function WeaveCrossing({
  warp,
  column,
  row,
  weft,
  input,
  id,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { weftOver, patch } = getWeaveJoint(input, row, column);
  const patternIndex = weftOver ? input.warp.length + row : column;
  const { x, y, width, height } = patch;
  const d = weftOver
    ? `M${x} ${y}h${width} M${x} ${y + height}h${width}`
    : `M${x} ${y}v${height} M${x + width} ${y}v${height}`;
  return (
    <>
      <rect
        data-crossing={`${row}:${column}`}
        data-over={weftOver ? weft.id : warp.id}
        {...patch}
        fill={`url(#${id}-band-${patternIndex})`}
      />
      <g data-top-edges={weftOver ? "weft" : "warp"}>
        <SteadyShape
          shape={{ kind: "path", d }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={tokens.color.text}
          strokeWidth={Math.min(3, scales.stroke(tokens.stroke.outline))}
        />
      </g>
    </>
  );
}
