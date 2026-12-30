import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useFineStroke } from "../useFineStroke";
import type { ReactNode } from "react";

type Props = {
  id: string;
  /** The bar of the day in the earlier snapshot. */
  bar: Readonly<{ x: number; y: number; width: number; height: number }>;
  accent: string;
};

/**
 * The outline of a day's bar in the earlier snapshot. It lies inside that
 * bar, so the bar and a report over it are never covered.
 */
export function PriorOutline({ id, bar, accent }: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const strokeWidth = useFineStroke();
  return (
    <SteadyRect
      data-prior-outline={id}
      x={bar.x + strokeWidth / 2}
      y={bar.y + strokeWidth / 2}
      width={bar.width - strokeWidth}
      height={bar.height - strokeWidth}
      fill="none"
      stroke={quiet}
      strokeWidth={strokeWidth}
      strokeDasharray={atomic.dash.stitch.join(" ")}
    />
  );
}
