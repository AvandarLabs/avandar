import { PairHighlight } from "./PairHighlight";
import type { RosterLayout } from "../getClinicLayoutFromInput";
import type { ClinicScene } from "../getClinicSceneFromFrame";
import type { ReactNode } from "react";

type Props = {
  layout: RosterLayout;
  highlights: ClinicScene["highlights"];
  accent: string;
};

/** Whichever pairs are brought out on this frame. */
export function PairHighlights({
  layout: { pitch, slotYs, bookings },
  highlights,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {bookings.map(({ slot, slotId }, index) => {
        const opacity = highlights[index];
        return opacity === undefined ? undefined : (
          <PairHighlight
            key={slotId}
            {...{ slotId, pitch, opacity, accent }}
            y={slotYs[slot]}
          />
        );
      })}
    </>
  );
}
