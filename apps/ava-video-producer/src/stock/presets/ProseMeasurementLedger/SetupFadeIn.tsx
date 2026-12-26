import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { SETUP_CUE } from "./ledgerScheduleHelpers";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<typeof CueFadeIn>, "cue" | "last" | "step">;

/**
 * What stands from the setup on. It is part of the picture on every frame, so
 * that the graphic is never without its parts, but nobody sees it before.
 */
export function SetupFadeIn({ frame, ...group }: Readonly<Props>): ReactNode {
  return frame < SETUP_CUE.cue ? (
    <g {...group} opacity={0} />
  ) : (
    <CueFadeIn {...group} frame={frame} {...SETUP_CUE} />
  );
}
