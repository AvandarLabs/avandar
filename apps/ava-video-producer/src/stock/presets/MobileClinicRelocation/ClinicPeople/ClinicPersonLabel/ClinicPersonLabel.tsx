import { FitText } from "../../../../primitives/FitText/FitText";
import { useStockWrappedTextSlot } from "../../../../primitives/useStockWrappedTextSlot";
import type { Input } from "../../MobileClinicRelocation.schema";
import type { ReactNode } from "react";

type Props = {
  person: Input["people"][number];
  index: number;
  x: number;
  y: number;
};

/** Renders the label label with authored geometry. */
export function ClinicPersonLabel({
  person,
  index,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const slot = useStockWrappedTextSlot(`people.${index}.label`);
  return (
    <FitText
      text={person.label}
      x={x - 20}
      y={y + 27}
      width={110}
      fontSize={12}
      maxLines={3}
      breakLongWords
      normalizeWhitespace
      slotContext={slot}
    />
  );
}
