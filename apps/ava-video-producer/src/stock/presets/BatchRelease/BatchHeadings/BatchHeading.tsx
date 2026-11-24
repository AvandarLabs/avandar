import { FitText } from "../../../primitives/FitText/FitText";
import { useBatchTextSlot } from "../useBatchTextSlot";
import type { ReactNode } from "react";

type Props = {
  slotId: string;
  text: string;
  x: number;
  width: number;
  maxLines: number;
};
/** A heading above one side of the boundary. */
export function BatchHeading({
  slotId,
  text,
  x,
  width,
  maxLines,
}: Readonly<Props>): ReactNode {
  const slot = useBatchTextSlot(slotId);
  return (
    <FitText
      slotContext={slot}
      text={text}
      x={x}
      y={64}
      width={width}
      fontSize={20}
      maxLines={maxLines}
      normalizeWhitespace
      breakLongWords
    />
  );
}
