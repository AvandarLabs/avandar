import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LAYER_CUES } from "./layerCues.constants";
import { useSheetStyle } from "./useSheetStyle";
import type { ReactNode } from "react";

type Props = {
  id: string;
  index: number;
  path: string;
  frame: number;
  /** Whether it stays once the homes are counted. */
  isKept: boolean;
};

/** How long the outlines take, at the theme's own tempo. */
const SLIDE_FRAMES = 22;
/** How far each outline lies from its place at first. */
const OFFSETS = [
  { x: -24, y: 18 },
  { x: 24, y: -18 },
] as const;

/** One layer's outline, which slides into its place on the map. */
export function SheetOutline({
  id,
  index,
  path,
  frame,
  isKept,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const style = useSheetStyle(index);
  const away =
    1 -
    getSteadyProgress({
      frame,
      from: LAYER_CUES.sheetsMove,
      to: Math.min(
        LAYER_CUES.sheetsMove + motion.scale(SLIDE_FRAMES),
        LAYER_CUES.sheetsRegistered,
      ),
      easing: motion.travel.easing,
    });
  const left = getCueProgress({
    frame,
    cue: LAYER_CUES.totals,
    frames: motion.exit.duration,
    last: LAYER_CUES.outlinesGone,
    easing: motion.exit.easing,
  });
  const { x, y } = OFFSETS[index];
  return (
    <g data-map-layer={id} transform={`translate(${x * away} ${y * away})`}>
      <SteadyShape
        shape={{ kind: "path", d: path }}
        profile={sketch.shape}
        {...style}
        strokeOpacity={isKept ? 1 : 1 - left}
      />
    </g>
  );
}
