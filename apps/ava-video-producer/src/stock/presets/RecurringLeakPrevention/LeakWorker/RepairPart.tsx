import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { LEAK_CUES } from "../leakScheduleHelpers";
import { ReplacementSeal } from "./ReplacementSeal";
import { TighteningTool } from "./TighteningTool";
import type { Input } from "../RecurringLeakPrevention.schema";
import type { LeakScene } from "../useLeakScene";
import type { ReactNode } from "react";

type Props = Pick<LeakScene, "hand" | "seal" | "turn"> & {
  gesture: Input["repair"]["gesture"];
  frame: number;
  accent: string;
};

/** What the worker brings: a seal that stays, or a wrench that goes back. */
export function RepairPart({
  hand,
  seal,
  turn,
  gesture,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <CueFadeIn frame={frame} {...LEAK_CUES.part}>
      {gesture === "tighten" ? (
        <TighteningTool {...{ hand, turn, accent }} />
      ) : (
        <ReplacementSeal {...{ seal, accent }} />
      )}
    </CueFadeIn>
  );
}
