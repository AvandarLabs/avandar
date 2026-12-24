import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  id: string;
  x: number;
  y: number;
  color: string;
  /** How strongly the case is accented, from 0 to 1. */
  accent: number;
};

/** The cross of one case, exactly at its place on the globe. */
export function CaseMark({
  id,
  x,
  y,
  color,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = Math.min(scales.stroke(tokens.stroke.emphasis), 4);
  const cross = {
    shape: {
      kind: "path",
      d: `M${x - 7} ${y - 7} L${x + 7} ${y + 7} M${x + 7} ${y - 7} L${x - 7} ${y + 7}`,
    },
    profile: tokens.sketch.shape,
    strokeLinecap: "round",
  } as const;
  return (
    <g data-incident-id={id} data-x={x} data-y={y}>
      <SteadyShape
        {...cross}
        data-incident-cross={id}
        stroke={color}
        strokeWidth={strokeWidth}
      />
      {accent > 0 ? (
        <g data-accented={id} opacity={accent}>
          <SteadyShape
            {...cross}
            stroke={tokens.color.highlight}
            strokeWidth={strokeWidth + 1}
          />
        </g>
      ) : undefined}
    </g>
  );
}
