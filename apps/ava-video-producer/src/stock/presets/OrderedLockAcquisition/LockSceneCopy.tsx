import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** The before/after heading and fixed study context. */
export function LockSceneCopy({ input, frame }: Readonly<Props>): ReactNode {
  return (
    <LabelSlots
      fits={[
        {
          slotId: "copy.state",
          fieldPath: ["copy", frame >= 140 ? "after" : "before"],
          envelopeTexts: [input.copy.before, input.copy.after],
        },
        { slotId: "copy.context", fieldPath: ["copy", "context"] },
      ]}
      labels={[
        [
          frame >= 140 ? input.copy.after : input.copy.before,
          50,
          30,
          850,
          14,
          1,
        ],
        [input.copy.context, 50, 595, 850, 14, 1],
      ]}
    />
  );
}
