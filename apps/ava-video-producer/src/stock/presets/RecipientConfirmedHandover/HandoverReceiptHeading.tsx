import { FitText } from "../../primitives/FitText/FitText";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = { heading: string; container: TextFitContainer };

/** Places the title inside the fixed receipt panel. */
export function HandoverReceiptHeading({
  heading,
  container,
}: Readonly<Props>): ReactNode {
  return (
    <FitText
      fit={{
        slotId: "receiptLabels.heading",
        fieldPath: ["receiptLabels", "heading"],
        container,
      }}
      text={heading}
      x={718}
      y={111}
      width={195}
      fontSize={12}
      maxLines={3}
      normalizeWhitespace
      breakLongWords
    />
  );
}
