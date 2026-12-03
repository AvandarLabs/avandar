import { HabitatCheckedLabel } from "../HabitatCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotIds: readonly string[];
};

/** Renders the checked habitat caption labels in authored order. */
export function HabitatCaptionSlots({ slotIds }: Readonly<Props>): ReactNode {
  return (
    <>
      {slotIds.map((slotId) => {
        return <HabitatCheckedLabel key={slotId} slotId={slotId} />;
      })}
    </>
  );
}
