import { BatteryCheckedLabel } from "../BatteryCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  termKey: string;
};

/** Renders the label label with authored geometry. */
export function BatteryEquationTermLabel({
  termKey,
}: Readonly<Props>): ReactNode {
  return <BatteryCheckedLabel slotId={`equation.${termKey}.label`} />;
}
