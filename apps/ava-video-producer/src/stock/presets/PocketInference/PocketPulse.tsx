import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  center: { x: number; y: number };
  /** How far the halo reaches. */
  reach: number;
  accent: string;
};

/** The middle of the pulse against its halo. */
const CORE_SHARE = 0.45;

/** The one pulse of the illustrated computation, with its halo. */
export function PocketPulse({
  center: { x, y },
  reach,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  return (
    <g data-inference-ripple="single" fill={accent}>
      <circle cx={x} cy={y} r={reach} fillOpacity={atomic.opacity["30"]} />
      <circle cx={x} cy={y} r={reach * CORE_SHARE} />
    </g>
  );
}
