import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ComputeCapacityConsolidation.schema";
import type { ReactNode } from "react";
/** Inputs for ComputeSummary. */
type Props = { input: Input; frame: number };
/** Resolved quantities retain their supplied denominator and copy. */
export function ComputeSummary({ input, frame }: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const total = input.jobs.reduce((sum, job) => {
    return sum + job.cpuHours;
  }, 0);
  return (
    <g>
      <g data-work="total" data-quantity={total}>
        <SceneLabel slotId="summary.work" />
      </g>
      <g opacity={motion.reveal(frame, 108)}>
        <SceneLabel slotId="summary.occupied" />
      </g>
      <SceneLabel slotId="copy.disclaimer" />
    </g>
  );
}
