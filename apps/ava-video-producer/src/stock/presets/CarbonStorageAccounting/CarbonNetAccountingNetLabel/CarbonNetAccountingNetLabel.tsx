import { CarbonCheckedFitText } from "../CarbonCheckedFitText";
import type { Input } from "../CarbonStorageAccounting.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
};

/** Renders the net label with authored geometry. */
export function CarbonNetAccountingNetLabel({
  input: _input,
}: Readonly<Props>): ReactNode {
  return <CarbonCheckedFitText slotId="copy.net" />;
}
