import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useChartLine } from "../useChartLine";
import type { ReactNode } from "react";

type Props = {
  /** The category whose name stood here. */
  id: string;
  left: number;
  right: number;
  /** The last baseline of the name. */
  y: number;
  /** How far the guide has appeared. */
  progress: number;
};

/** The space under a name's last baseline, clear of its tails. */
const DROP = 8;

/**
 * A faint line under the place a name stood in at first, like the line of an
 * empty form field. It runs below the name, so that a name on its way to the
 * bar never passes over it.
 */
export function NameLaneGuide({
  id,
  left,
  right,
  y,
  progress,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useChartLine();
  const guideY = y + DROP;
  // An author asked for this guide, so no theme makes it invisible.
  const strength = Math.max(tokens.alpha.dimmed, atomic.opacity["35"]);
  return (
    <g data-before-guide={id} opacity={progress * strength}>
      <SteadyShape
        shape={{ kind: "line", x1: left, x2: right, y1: guideY, y2: guideY }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.textMuted}
        strokeWidth={strokeWidth}
        strokeDasharray={tokens.dash.guide.join(" ")}
      />
    </g>
  );
}
