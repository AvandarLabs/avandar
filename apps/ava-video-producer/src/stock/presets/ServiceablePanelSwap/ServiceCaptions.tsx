import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

type Props = { slots: readonly TextSlot[]; frame: number };

const ALWAYS_CAPTION_IDS = [
  "labels.whole",
  "labels.retained",
  "labels.example",
  "workerLabel",
] as const;

const POST_SWAP_CAPTION_IDS = ["labels.changed", "labels.removed"] as const;

/**
 * Labels distinguish retained neighbors and the physically removed original.
 */
export function ServiceCaptions({ slots, frame }: Readonly<Props>): ReactNode {
  return (
    <g>
      <CheckedLabels slots={slots} ids={ALWAYS_CAPTION_IDS} />
      {frame >= 117 ? (
        <CheckedLabels slots={slots} ids={POST_SWAP_CAPTION_IDS} />
      ) : undefined}
    </g>
  );
}
