import { LunchCheckedLabel } from "../LunchCheckedLabel";
import type { ReactNode } from "react";

type Props = { index: number };

/** Names a learner above their meal tray for `LunchTray`. */
export function LearnerLabel({ index }: Readonly<Props>): ReactNode {
  return <LunchCheckedLabel slotId={`learners.${index}.label`} x={0} y={122} />;
}
