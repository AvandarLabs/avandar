import { OutreachCheckedLabel } from "./OutreachCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  index: number;
  digit: string;
  label: string;
  rowY: number;
  color: string;
};

/** Renders the right-column index and label for one household row. */
export function HouseholdListLabels(props: Readonly<Props>): ReactNode {
  const { index, digit, label, rowY, color } = props;
  return (
    <>
      <OutreachCheckedLabel
        slotId={`households.${index}.listIndex`}
        text={digit}
        x={615}
        y={rowY}
        width={25}
        fontSize={12}
        maxLines={1}
        color={color}
        breakLongWords={false}
      />
      <OutreachCheckedLabel
        slotId={`households.${index}.label`}
        text={label}
        x={650}
        y={rowY}
        width={270}
        fontSize={12}
        maxLines={2}
      />
    </>
  );
}
