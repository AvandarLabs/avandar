import { ConvoyCheckedLabel } from "../ConvoyCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slots: ReadonlyArray<Readonly<{ slotId: string; color: string }>>;
};

/** Renders the convoy caption rail labels from their checked text slots. */
export function ConvoyCaptionSlots({ slots }: Readonly<Props>): ReactNode {
  return (
    <>
      {slots.map(({ slotId, color }) => {
        return (
          <ConvoyCheckedLabel key={slotId} slotId={slotId} color={color} />
        );
      })}
    </>
  );
}
