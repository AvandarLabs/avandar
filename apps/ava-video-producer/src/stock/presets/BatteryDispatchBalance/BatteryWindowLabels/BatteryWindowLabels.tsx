import { BatteryCheckedLabel } from "../BatteryCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotIds: readonly string[];
};

/** Renders the text label with authored geometry. */
export function BatteryWindowLabels({ slotIds }: Readonly<Props>): ReactNode {
  return (
    <>
      {slotIds.map((slotId) => {
        return <BatteryCheckedLabel key={slotId} slotId={slotId} />;
      })}
    </>
  );
}
