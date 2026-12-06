import { FitText } from "../../../primitives/FitText/FitText";
import type { ReactNode } from "react";

type Props = {
  field: "intakeLabel" | "destinationLabel";
  text: string;
  x: number;
  width: number;
  maxLines: number;
};
/** A heading above one side of the boundary. */
export function BatchHeading({
  field,
  text,
  x,
  width,
  maxLines,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      fit={{ slotId: field, fieldPath: [field] }}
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
