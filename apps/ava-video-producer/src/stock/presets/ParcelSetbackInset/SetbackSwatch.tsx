import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = { accent: string; hatchId: string };

const BOX = { x: 42, y: 73, width: 32, height: 14 } as const;
/** The heaviest line that leaves the hatch between the two visible. */
const HEAVIEST = 3;

/** A piece of the map along a plot: outline, hatch and inner line. */
export function SetbackSwatch({ accent, hatchId }: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const strokeWidth = Math.min(useCappedStroke("default"), HEAVIEST);
  const edges = [
    { x: BOX.x, stroke: quiet },
    { x: BOX.x + BOX.width, stroke: color.accentAlt },
  ];
  return (
    <g data-setback-swatch="">
      <rect {...BOX} fill={color.surface} />
      <rect {...BOX} fill={`url(#${hatchId})`} />
      {edges.map(({ x, stroke }) => {
        return (
          <SteadyShape
            key={x}
            shape={{
              kind: "line",
              x1: x,
              y1: BOX.y,
              x2: x,
              y2: BOX.y + BOX.height,
            }}
            profile={sketch.shape}
            {...{ stroke, strokeWidth }}
          />
        );
      })}
    </g>
  );
}
