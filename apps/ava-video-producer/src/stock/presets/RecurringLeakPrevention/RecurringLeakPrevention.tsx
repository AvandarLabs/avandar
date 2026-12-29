import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { LeakPipe } from "./LeakPipe/LeakPipe";
import { PipeWalls } from "./LeakPipe/PipeWalls";
import { LEAK_CUES } from "./leakScheduleHelpers";
import { LeakHeadlines } from "./LeakWords/LeakHeadlines";
import { SetupWords } from "./LeakWords/SetupWords";
import { CatchTray } from "./LeakWorker/CatchTray";
import { JointRing } from "./LeakWorker/JointRing";
import { LeakWorker } from "./LeakWorker/LeakWorker";
import { RepairPart } from "./LeakWorker/RepairPart";
import { useLeakScene } from "./useLeakScene";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./RecurringLeakPrevention.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

const EXAMPLE_FITS = [
  { slotId: "labels.example", fieldPath: ["labels", "example"] },
];

/**
 * A tray catches the drops, only the repair can stop them, and only a test with
 * running water shows whether it did.
 */
export function RecurringLeakPrevention({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const scene = useLeakScene({ frame, input });
  const { fixtureLabel, workerLabel, repair, retest, labels } = input;
  const { hand, seal, turn, trayX, exits } = scene;
  const setup = { frame, ...LEAK_CUES.setup };
  return (
    <g>
      <LabelSlots
        fits={EXAMPLE_FITS}
        labels={[[labels.example, 60, 570, 840, 14, 2]]}
      />
      <PipeWalls accent={accent} />
      <CueFadeIn {...setup}>
        <SetupWords {...{ fixtureLabel, workerLabel }} />
        <LeakPipe {...scene} {...{ retest, frame }} />
      </CueFadeIn>
      <JointRing {...{ frame, accent }} />
      <CatchTray {...{ trayX, frame, accent }} />
      <RepairPart
        {...{ hand, seal, turn, frame, accent }}
        gesture={repair.gesture}
      />
      <CueFadeIn {...setup}>
        <LeakWorker {...{ hand, accent }} />
      </CueFadeIn>
      <LeakHeadlines {...{ input, exits, frame }} />
    </g>
  );
}
