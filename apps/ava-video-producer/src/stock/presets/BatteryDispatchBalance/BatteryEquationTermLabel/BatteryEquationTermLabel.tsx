import { FitText } from "../../../primitives/FitText/FitText";
import type { Input } from "../BatteryDispatchBalance.schema";
import type { ReactNode } from "react";

type Props = { label: string; labelField: keyof Input["copy"]; index: number };

/** Renders the label label with authored geometry. */
export function BatteryEquationTermLabel({
  label,
  labelField,
  index,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      text={label}
      fit={{
        slotId: `equation.${index}.label`,
        fieldPath: ["copy", labelField],
      }}
      x={32 + index * 152}
      y={455}
      width={124}
      fontSize={12}
      maxLines={4}
      breakLongWords
      normalizeWhitespace
    />
  );
}
