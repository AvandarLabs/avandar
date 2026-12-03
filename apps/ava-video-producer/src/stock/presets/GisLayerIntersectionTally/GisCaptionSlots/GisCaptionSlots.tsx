import { GisCheckedLabel } from "../GisCheckedLabel";
import type { ReactNode } from "react";

type CaptionEntry = {
  slotId: string;
  color?: string;
};

type Props = {
  slots: readonly CaptionEntry[];
};

/** Renders the GIS caption slots through the checked label wrapper. */
export function GisCaptionSlots({ slots }: Readonly<Props>): ReactNode {
  return (
    <>
      {slots.map(({ slotId, color }) => {
        return <GisCheckedLabel key={slotId} slotId={slotId} color={color} />;
      })}
    </>
  );
}
