import { CarbonCheckedFitText } from "../CarbonCheckedFitText";
import type { ReactNode } from "react";

const NET_QUANTITY_SLOT_IDS = [
  "net.retained",
  "net.emissions",
  "net.result",
] as const;

type Props = {
  retained: number;
  emissions: number;
};

/** Renders the string label with authored geometry. */
export function CarbonNetQuantities({
  retained: _retained,
  emissions: _emissions,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {NET_QUANTITY_SLOT_IDS.map((slotId) => {
        return <CarbonCheckedFitText key={slotId} slotId={slotId} />;
      })}
    </>
  );
}
