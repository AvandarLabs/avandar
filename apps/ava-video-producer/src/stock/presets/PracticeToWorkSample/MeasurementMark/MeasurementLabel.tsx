import { PracticeCheckedLabel } from "../PracticeCheckedLabel";
import type { ReactNode } from "react";

type Props = { isPractice: boolean };

/** The measured value and its unit, under the mark. */
export function MeasurementLabel({ isPractice }: Readonly<Props>): ReactNode {
  return (
    <PracticeCheckedLabel
      slotId={isPractice ? "measurements.practice" : "measurements.application"}
      x={30}
      y={95}
    />
  );
}
