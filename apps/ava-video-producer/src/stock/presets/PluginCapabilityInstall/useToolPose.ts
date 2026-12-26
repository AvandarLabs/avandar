import { Motion } from "../../../motion";
import { getCueProgress } from "../../primitives/CueFadeIn/getCueProgress/getCueProgress";
import { getSteadyProgress } from "../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { INSTALL_CUES } from "./installCues";
import { TOOL } from "./installPlaces";
import type { Input } from "./PluginCapabilityInstall.schema";

/** Frames the tool takes to appear, before the theme's tempo. */
const APPEAR_FRAMES = 20;

/** Where the tool is on a frame, and how much of it can be seen. */
export function useToolPose({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): { y: number; opacity: number } {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { toolAppears, toolThere, decided, seated } = INSTALL_CUES;
  const moved =
    input.installation.choice === "install"
      ? getSteadyProgress({
          frame,
          from: decided,
          to: seated,
          easing: motion.travel.easing,
        })
      : 0;
  return {
    y: Motion.mix({ t: moved, from: TOOL.outsideY, to: TOOL.seatedY }),
    opacity: getCueProgress({
      frame,
      cue: toolAppears,
      frames: motion.scale(APPEAR_FRAMES),
      last: toolThere,
      easing: motion.reveal.easing,
    }),
  };
}
