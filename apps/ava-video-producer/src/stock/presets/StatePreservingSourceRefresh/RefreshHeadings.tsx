import { FitText } from "../../primitives/FitText/FitText";
import { RefreshStateHeading } from "./RefreshStateHeading";
import type { Input } from "./StatePreservingSourceRefresh.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** Names the preserved and refreshed fields and describes the active state. */
export function RefreshHeadings({ input, frame }: Readonly<Props>): ReactNode {
  return (
    <g>
      <FitText
        normalizeWhitespace
        breakLongWords
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
        text={input.copy.context}
        x={50}
        y={580}
        width={850}
        fontSize={14}
        maxLines={1}
      />
      <RefreshStateHeading input={input} frame={frame} />
      <FitText
        normalizeWhitespace
        breakLongWords
        fit={{ slotId: "labels.derived", fieldPath: ["labels", "derived"] }}
        text={input.labels.derived}
        x={220}
        y={58}
        width={350}
        fontSize={14}
        maxLines={3}
      />
      <FitText
        normalizeWhitespace
        breakLongWords
        fit={{ slotId: "labels.human", fieldPath: ["labels", "human"] }}
        text={input.labels.human}
        x={610}
        y={58}
        width={290}
        fontSize={14}
        maxLines={3}
      />
    </g>
  );
}
