import { FitText } from "../../primitives/FitText/FitText";
import type { ReactNode } from "react";

/** The heading over the whole graphic. */
export function SpliceTitle({ text }: Readonly<{ text: string }>): ReactNode {
  return (
    <FitText
      text={text}
      fit={{ slotId: "title", fieldPath: ["title"] }}
      x={64}
      y={50}
      width={832}
      fontSize={24}
      maxLines={2}
      breakLongWords
      normalizeWhitespace
    />
  );
}
