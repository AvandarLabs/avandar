import { FitText } from "../../primitives/FitText/FitText";
import { LockStateHeading } from "./LockStateHeading";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };

/** The before/after heading and fixed study context. */
export function LockSceneCopy(props: Readonly<Props>): ReactNode {
  return (
    <g>
      <LockStateHeading {...props} />
      <FitText
        normalizeWhitespace
        breakLongWords
        fit={{ slotId: "copy.context", fieldPath: ["copy", "context"] }}
        text={props.input.copy.context}
        x={50}
        y={595}
        width={850}
        fontSize={14}
        maxLines={1}
      />
    </g>
  );
}
