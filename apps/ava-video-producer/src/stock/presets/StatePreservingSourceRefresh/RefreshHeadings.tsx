import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { Input } from "./StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** Names the preserved and refreshed fields and describes the active state. */
export function RefreshHeadings({ input, frame }: Readonly<Props>): ReactNode {
  const stateField = frame >= 140 ? "after" : "before";
  return (
    <LabelSlots
      fits={[
        { slotId: "copy.context", fieldPath: ["copy", "context"] },
        {
          slotId: "copy.state",
          fieldPath: ["copy", stateField],
          envelopeTexts: [input.copy.before, input.copy.after],
        },
        { slotId: "labels.derived", fieldPath: ["labels", "derived"] },
        { slotId: "labels.human", fieldPath: ["labels", "human"] },
      ]}
      labels={[
        [input.copy.context, 50, 580, 850, 14, 1],
        [input.copy[stateField], 50, 30, 850, 14, 1],
        [input.labels.derived, 220, 58, 350, 14, 3],
        [input.labels.human, 610, 58, 290, 14, 3],
      ]}
    />
  );
}
