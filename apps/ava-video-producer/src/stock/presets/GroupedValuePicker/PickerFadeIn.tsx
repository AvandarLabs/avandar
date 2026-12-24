import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPickerCueProgress } from "./getPickerCueProgress";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<"g">, "opacity" | "from"> & {
  frame: number;
  /** The first frame it is seen on. */
  cue: number;
  /** The frame it stands by under every theme. */
  last: number;
  /** The step of the theme's motion it takes as long as. */
  step: "reveal" | "exit" | "entrance" | "press";
  [data: `data-${string}`]: string | number | boolean | undefined;
};

/** Parts of the graphic that appear together on a cue, and not before it. */
export function PickerFadeIn({
  frame,
  cue,
  last,
  step,
  ...group
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { easing } = step === "entrance" ? motion.entrance : motion.reveal;
  const frames = motion[step].duration;
  return frame < cue ? null : (
    <g
      {...group}
      opacity={getPickerCueProgress({ frame, cue, frames, last, easing })}
    />
  );
}
