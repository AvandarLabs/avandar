import { getSteadyProgress } from "../../../primitives/getSteadyProgress/getSteadyProgress";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPermissionLineY } from "../getPermissionLineY";
import { PERMISSION_CUES } from "../permissionCues.constants";
import {
  PERMISSION_LINES,
  PERMISSION_RESULT,
} from "../permissionLayout.constants";
import type { PermissionPlan } from "../getPermissionPlanFromInput";

type Options = Pick<PermissionPlan, "effective"> & { frame: number };

/** Frames of its two moves, as the theme's tempo scales them. */
const FRAMES = { arrive: 10, climb: 24 };

/** How far the ring has come from its waiting place, and up to its role. */
export function useRingY({ effective, frame }: Readonly<Options>): number {
  const { scale, travel } = GraphicThemeHooks.useGraphicMotion();
  const getProgress = (step: "arrive" | "climb"): number => {
    const from = PERMISSION_CUES[step];
    const frames = Math.max(1, scale(FRAMES[step]));
    const to = Math.min(from + frames, PERMISSION_CUES[`${step}End`]);
    return getSteadyProgress({ frame, from, to, easing: travel.easing });
  };
  const { waiting } = PERMISSION_RESULT;
  const { lowest } = PERMISSION_LINES;
  return (
    waiting +
    (lowest - waiting) * getProgress("arrive") +
    (getPermissionLineY(effective) - lowest) * getProgress("climb")
  );
}
