import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PLOT } from "./kernelPlaces.constants";
import type { Input } from "./KernelDensitySpread.schema";
import type { ReactNode } from "react";

type Props = {
  point: Input["points"][number];
  radius: number;
  color: string;
  opacity?: number;
  [data: `data-${string}`]: string | undefined;
};

/** How far one point reaches. */
export function KernelRim({
  point,
  radius,
  color,
  opacity,
  ...data
}: Readonly<Props>): ReactNode {
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.shape;
  const strokeWidth = useCappedStroke("hairline");
  return (
    <SteadyShape
      {...data}
      shape={{
        kind: "circle",
        cx: PLOT.x + point.x * PLOT.scale,
        cy: PLOT.y + point.y * PLOT.scale,
        r: radius * PLOT.scale,
      }}
      profile={profile}
      fill="none"
      stroke={color}
      strokeOpacity={opacity}
      strokeWidth={strokeWidth}
    />
  );
}
