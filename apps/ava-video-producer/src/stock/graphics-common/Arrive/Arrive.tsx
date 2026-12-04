import { Motion } from "../../../motion";
import { TextFitVisible } from "../../textFit/TextFitVisible/TextFitVisible";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { Arrival } from "./Arrival";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  at?: number;
  index?: number;
  children: ReactNode;
};

/**
 * Fades children in with the theme's entrance motion and entrance style: a
 * rise, a plain fade, a scale up about the children's own centre, or a cut
 * on the cue.
 */
export function Arrive({
  frame,
  at = 12,
  index = 0,
  children,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const start = at + index * motion.stagger.list;
  const progress = Motion.ramp({
    frame,
    at: start,
    dur: motion.entrance.duration,
    easing: motion.entrance.easing,
  });
  return (
    <TextFitVisible isVisible={progress >= 0.5}>
      <Arrival motion={motion} frame={frame} start={start} progress={progress}>
        {children}
      </Arrival>
    </TextFitVisible>
  );
}
