import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { PERSON_SIZE, SHOULDER } from "../leakLayout.constants";
import { WorkerArm } from "./WorkerArm";
import type { LeakScene } from "../useLeakScene";
import type { ReactNode } from "react";

/** The worker, whose near arm holds the tray and then the repair. */
export function LeakWorker({
  hand,
  accent,
}: Readonly<Pick<LeakScene, "hand"> & { accent: string }>): ReactNode {
  return (
    <>
      <g data-worker-part="body">
        <PersonGlyph
          {...SHOULDER}
          size={PERSON_SIZE}
          role="worker"
          color={accent}
          omittedArms="right"
        />
      </g>
      <WorkerArm hand={hand} accent={accent} />
    </>
  );
}
