import { MarketCheckedLabel } from "../MarketCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotIds: readonly string[];
};

/** Renders the checked caption and role labels with authored geometry. */
export function MarketCaptionSlots({ slotIds }: Readonly<Props>): ReactNode {
  return (
    <>
      {slotIds.map((slotId) => {
        return <MarketCheckedLabel key={slotId} slotId={slotId} />;
      })}
    </>
  );
}
