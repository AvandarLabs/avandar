import { TrayFitText } from "../TrayFitText";
import type { ReactNode } from "react";

type Props = { text: string; learnerIndex: number; offsetX: number };

/** Names a learner below their meal tray for `LunchTray`. */
export function LearnerLabel({
  text,
  learnerIndex,
  offsetX,
}: Readonly<Props>): ReactNode {
  return (
    <TrayFitText
      canvasOffset={{ x: offsetX, y: 0 }}
      slotId={`learners.${learnerIndex}.label`}
      fieldPath={["learners", learnerIndex, "label"]}
      text={text}
      x={0}
      y={122}
      width={132}
      fontSizePx={14}
      maxLines={3}
      anchor="middle"
      breakLongWords
      normalizeWhitespace
    />
  );
}
