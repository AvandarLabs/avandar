import { ObservationCheckedLabel } from "../ObservationCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotIds: readonly string[];
};

/** Renders the checked caption labels with authored geometry. */
export function ObservationCaptionSlots({
  slotIds,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {slotIds.map((slotId) => {
        return <ObservationCheckedLabel key={slotId} slotId={slotId} />;
      })}
    </>
  );
}
