import { JOINT, TRAY } from "../leakLayout.constants";
import { LEAK_CUES } from "../leakScheduleHelpers";
import { DROP_RADIUS, getDrops } from "./getDrops";
import { OutletFlow } from "./OutletFlow";
import { SideLeak } from "./SideLeak";
import type { Input } from "../RecurringLeakPrevention.schema";
import type { LeakScene } from "../useLeakScene";
import type { ReactNode } from "react";

type Props = Pick<LeakScene, "water" | "trayX" | "dropsExit"> &
  Pick<Input, "retest"> & { frame: number };

/** Whether the tray is there and reaches under the falling drops. */
function _isCaught({
  frame,
  trayX,
}: Readonly<{ frame: number; trayX: number }>): boolean {
  return (
    frame >= LEAK_CUES.tray.cue && trayX + TRAY.width >= JOINT.x - DROP_RADIUS
  );
}

/** What runs in the pipe: the outlet's water, and the drops at the joint. */
export function LeakPipe({
  water,
  trayX,
  dropsExit,
  retest,
  frame,
}: Readonly<Props>): ReactNode {
  const isBack = water.from === 0;
  const drops = getDrops({
    frame,
    retest,
    isCaught: _isCaught({ frame, trayX }),
  });
  return (
    <>
      <OutletFlow water={water} frame={frame} />
      <SideLeak drops={drops} opacity={isBack ? 1 : 1 - dropsExit} />
    </>
  );
}
