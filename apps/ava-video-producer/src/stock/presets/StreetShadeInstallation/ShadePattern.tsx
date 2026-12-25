import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  kind: "existing" | "proposal" | "installed";
  x: number;
  /** The first baseline of the words it stands in front of. */
  baseline: number;
};

/** A small sample of how a kind of shade is drawn on the bars. */
export function ShadePattern({
  kind,
  x,
  baseline,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { color, dash } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const isExisting = kind === "existing";
  return (
    <g data-pattern={kind}>
      <SteadyRect
        x={x}
        y={baseline - 10}
        width={14}
        height={10}
        fill={isExisting ? color.accentAlt : "none"}
        fillOpacity={isExisting ? scales.wash(atomic.opacity["30"]) : undefined}
        stroke={isExisting ? color.accentAlt : color.text}
        strokeWidth={strokeWidth}
        strokeDasharray={
          kind === "proposal" ? dash.planned.join(" ") : undefined
        }
      />
    </g>
  );
}
