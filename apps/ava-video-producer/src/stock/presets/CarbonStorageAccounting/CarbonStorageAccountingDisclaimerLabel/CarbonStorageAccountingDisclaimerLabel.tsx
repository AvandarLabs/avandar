import { CarbonCheckedFitText } from "../CarbonCheckedFitText";
import type { CarbonStorageAccounting } from "../CarbonStorageAccounting";
import type { ReactNode } from "react";

type Props = {
  input: Parameters<typeof CarbonStorageAccounting>[0]["input"];
};

/** Renders the disclaimer label with authored geometry. */
export function CarbonStorageAccountingDisclaimerLabel({
  input: _input,
}: Readonly<Props>): ReactNode {
  return <CarbonCheckedFitText slotId="copy.disclaimer" />;
}
